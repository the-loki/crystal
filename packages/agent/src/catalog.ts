import type { Optional } from "@crystal/core";
import { type ErrorCode, failure, type Result, success } from "./result.ts";
import { type ObjectSchema, schema, supported, validate } from "./schema.ts";

const permissions = ["read", "write", "debug", "external"] as const;
export type Permission = (typeof permissions)[number];

interface Summary {
  id: string;
  summary: string;
  permission: Permission;
  /** Extra grants needed in addition to the primary permission. */
  requires?: readonly Permission[];
}

export interface Operation<T extends object = object> extends Summary {
  input: ObjectSchema<T>;
  run(args: T): unknown;
}

export function operation<T extends object>(spec: Operation<T>): Operation {
  return spec;
}

export function authorized(
  grants: ReadonlySet<Permission>,
  { permission, requires }: Pick<Operation, "permission" | "requires">,
) {
  if (!grants.has(permission)) return false;
  if (requires === undefined) return true;
  if (!Array.isArray(requires)) return false;
  for (const extra of requires) if (!grants.has(extra)) return false;
  return true;
}

function checked(entry: Operation): Operation {
  const copy = { ...summary(entry), input: structuredClone(entry.input), run: entry.run };
  if (
    typeof copy.id !== "string" ||
    !/^[a-zA-Z][a-zA-Z0-9._:/-]{0,127}$/.test(copy.id) ||
    typeof copy.summary !== "string" ||
    !copy.summary.trim() ||
    copy.summary.length > 512 ||
    !permissions.includes(copy.permission) ||
    typeof copy.run !== "function" ||
    copy.input?.type !== "object" ||
    !supported(copy.input)
  )
    throw new TypeError("Invalid operation or unsupported input schema.");
  return copy;
}

function missing() {
  return failure("NOT_FOUND", "Operation unavailable.");
}

function summary({ id, summary, permission, requires }: Operation): Summary {
  if (requires === undefined) return { id, summary, permission };
  if (!Array.isArray(requires) || requires.length >= permissions.length)
    throw TypeError("Invalid additional permissions");
  const extra = [...requires];
  if (
    new Set([permission, ...extra]).size !== extra.length + 1 ||
    !extra.every((p) => permissions.includes(p))
  )
    throw TypeError("Invalid additional permissions");
  return { id, summary, permission, requires: extra };
}

interface Search {
  query?: string;
  cursor?: string;
  limit?: number;
}
interface Page {
  items: Summary[];
  revision: number;
  nextCursor?: string;
}

export const searchSchema = schema.object({
  query: schema.optional(schema.string({ maxLength: 128 })),
  limit: schema.optional(schema.integer({ minimum: 1, maximum: 50 })),
  cursor: schema.optional(schema.string({ maxLength: 1024 })),
});

function search(
  entries: Operation[],
  permissions: Set<Permission>,
  revision: number,
  options: Search,
): Result<Page> {
  const error = validate(searchSchema, options);
  if (error) return error;
  const { query = "", limit = 10, cursor } = options;
  const term = query.trim().toLowerCase();
  const key = (index: number) =>
    `${index}:${JSON.stringify([revision, [...permissions].sort(), term])}`;
  const start = cursor === undefined ? 0 : Number.parseInt(cursor, 10);
  if (
    cursor !== undefined &&
    (!Number.isSafeInteger(start) || start <= 0 || start >= entries.length || cursor !== key(start))
  )
    return failure("STALE_CURSOR", "Restart the search without a cursor.", "/cursor");
  const items: Summary[] = [];
  for (let index = start; index < entries.length; index++) {
    const entry = entries[index];
    if (!authorized(permissions, entry)) continue;
    if (!`${entry.id} ${entry.summary}`.toLowerCase().includes(term)) continue;
    if (items.length === limit) return success({ revision, items, nextCursor: key(index) });
    items.push(summary(entry));
  }
  return success({ revision, items });
}

interface Trace {
  sequence: number;
  id: string;
  code: ErrorCode | "OK";
}

function detached(value: unknown): Result<unknown> {
  try {
    const json = JSON.stringify(value ?? null, (_, item) => {
      if (typeof item === "number" && !Number.isFinite(item)) throw new TypeError();
      if (typeof item === "function" || typeof item === "symbol" || typeof item === "undefined")
        throw new TypeError();
      return item;
    });
    return success(JSON.parse(json));
  } catch {
    return failure("INVALID_RESULT", "Expected JSON output. Inspect the state before retrying.");
  }
}

async function execute(
  entry: Optional<Operation>,
  args: unknown,
  stale: boolean,
): Promise<Result<unknown>> {
  if (!entry) return missing();
  if (stale) return failure("STALE_REVISION", "Describe this operation again.");
  try {
    const input = structuredClone(args);
    const error = validate(entry.input, input, "/args");
    return error ?? detached(await entry.run(input as object));
  } catch {
    return failure("EXECUTION_FAILED", "Operation failed. Inspect the state before retrying.");
  }
}

export class Catalog {
  #limit: number;
  #history: Trace[] = [];
  #sequence = 0;

  constructor(historyLimit = 128) {
    if (!Number.isSafeInteger(historyLimit) || historyLimit < 0 || historyLimit > 4096)
      throw new RangeError("History capacity must be an integer in [0, 4096].");
    this.#limit = historyLimit;
  }

  history(): Trace[] {
    return structuredClone(this.#history);
  }

  #record(id: string, result: Result<unknown>) {
    if (!this.#limit) return;
    if (this.#history.length === this.#limit) this.#history.shift();
    this.#history.push({
      sequence: ++this.#sequence,
      id: typeof id === "string" ? id.slice(0, 128) : "",
      code: result.ok ? "OK" : result.error.code,
    });
  }

  #operations = new Map<string, Operation>();

  #index: Operation[] = [];
  #revision = 0;

  #refresh() {
    this.#revision++;
    this.#index = [...this.#operations.values()].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
  }
  install(entries: readonly Operation[], beforePublish?: () => undefined) {
    const pending = new Map<string, Operation>();
    for (const entry of entries) {
      if (this.#operations.has(entry.id) || pending.has(entry.id))
        throw new Error(`Duplicate operation: ${entry.id}`);
      pending.set(entry.id, checked(entry));
    }
    // A host can reject the module without making its contracts visible or stale.
    const revision = this.#revision;
    beforePublish?.();
    if (revision !== this.#revision) throw Error("Catalog changed during installation");
    for (const [id, entry] of pending) this.#operations.set(id, entry);
    if (pending.size) this.#refresh();
    return () => {
      if (!pending.size) return;
      for (const id of pending.keys()) this.#operations.delete(id);
      pending.clear();
      this.#refresh();
    };
  }

  connect(grants: readonly Permission[] = []) {
    const permissions = new Set(grants);
    const accessible = (entry: Operation) => authorized(permissions, entry);
    const lookup = (id: string) => {
      const entry = this.#operations.get(id);
      return entry && accessible(entry) ? entry : undefined;
    };
    return {
      search: (options: Search = {}) => search(this.#index, permissions, this.#revision, options),
      describe: (id: string) => {
        const entry = lookup(id);
        return entry
          ? success({
              ...summary(entry),
              input: structuredClone(entry.input),
              revision: this.#revision,
            })
          : missing();
      },
      invoke: async (id: string, args: unknown = {}, revision?: number) => {
        const result = await execute(
          lookup(id),
          args,
          revision !== undefined && revision !== this.#revision,
        );
        this.#record(id, result);
        return result;
      },
    };
  }
}

export type Agent = ReturnType<Catalog["connect"]>;
