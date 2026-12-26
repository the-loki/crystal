import { operation, schema as s } from "@crystal/agent";
import type { GeometryStream } from "./stream.ts";

export function geometryOperations(stream: GeometryStream, prefix = "geometry") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect geometry selection, triangle counts, load failures and budgets",
      input: s.object({}),
      run: () => stream.stats(),
    }),
    operation({
      id: `${prefix}.page`,
      permission: "debug",
      summary: "Inspect one resident cluster and its children by ID",
      input: s.object({ id: s.string({ minLength: 1, maxLength: 256 }) }),
      run: ({ id }) => stream.page(id),
    }),
    operation({
      id: `${prefix}.limits`,
      permission: "write",
      summary: "Change geometry byte and concurrent loading limits for the next update",
      input: s.object({
        maxBytes: s.optional(s.integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER })),
        maxLoads: s.optional(s.integer({ minimum: 1, maximum: 256 })),
      }),
      run: (settings) => {
        stream.setLimits(settings);
        return { scheduled: true };
      },
    }),
    operation({
      id: `${prefix}.retry`,
      permission: "write",
      summary: "Clear failed page requests to retry them in the next selection",
      input: s.object({}),
      run: () => {
        stream.retry();
        return { scheduled: true };
      },
    }),
  ];
}
