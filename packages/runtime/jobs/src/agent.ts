import { operation, schema as s } from "@crystal/agent";
import type { Jobs } from "./index.ts";

export function jobOperations<I, O>(pool: Jobs<I, O>, { cancel = false } = {}) {
  const entries = [
    operation({
      id: "jobs.stats",
      permission: "read",
      summary: "Inspect worker usage, reserved bytes and job outcomes",
      input: s.object({}),
      run: () => pool.stats(),
    }),
    operation({
      id: "jobs.list",
      permission: "debug",
      summary: "List outstanding jobs by submission ID without exposing payloads",
      input: s.object({
        after: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 128 })),
      }),
      run: (options) => pool.list(options),
    }),
  ];
  if (cancel)
    entries.push(
      operation({
        id: "jobs.cancel",
        permission: "write",
        summary: "Cancel one queued or running job by submission ID",
        input: s.object({ id: s.integer({ minimum: 1 }) }),
        run: ({ id }) => ({ changed: pool.cancel(id) }),
      }),
    );
  return entries;
}
