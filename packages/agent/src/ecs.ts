import type { Component, Entity, World } from "@crystal/core";
import { operation } from "./catalog.ts";
import { type ObjectSchema, schema as s } from "./schema.ts";

interface Description {
  id: string;
  summary: string;
}

export function inspectComponent<T>(
  world: World,
  type: Component<T>,
  { id, summary, project }: Description & { project(value: Readonly<T>, entity: Entity): unknown },
) {
  if (typeof project !== "function") throw TypeError("A component projection is required");
  return operation({
    id,
    summary,
    permission: "read",
    input: s.object({
      entities: s.array(s.integer({ minimum: 1 }), { minItems: 1, maxItems: 64 }),
    }),
    run: ({ entities }) =>
      entities.map((entity) => {
        if (!world.has(entity, type)) return { id: entity, missing: true };
        return { id: entity, value: project(world.get(entity, type) as T, entity) };
      }),
  });
}

export function inputCommand<Input, Args extends object, const Output extends Input>(
  host: { send(input: Input): unknown },
  {
    id,
    summary,
    input,
    command,
  }: Description & { input: ObjectSchema<Args>; command(args: Args): Output },
) {
  if (typeof command !== "function") throw TypeError("An input command is required");
  return operation({
    id,
    summary,
    permission: "write",
    input,
    run(args) {
      const result = host.send(command(args));
      if (result && typeof result === "object" && "queued" in result)
        return { queued: result.queued !== false };
      return { queued: result !== false };
    },
  });
}
