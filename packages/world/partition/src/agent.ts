import { operation, schema as s } from "@crystal/agent";
import type { Partition } from "./index.ts";

export function partitionOperations<T>(stream: Partition<T>) {
  return [
    operation({
      id: "partition.stats",
      permission: "read",
      input: s.object({}),
      summary: "Read cell counts, pending loads, cancellations and cleanup failures",
      run: () => stream.stats(),
    }),
    operation({
      id: "partition.list",
      permission: "debug",
      summary: "List cell targets, residency, priorities and proxy coverage in stable ID order",
      input: s.object({
        after: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 128 })),
      }),
      run: (args) => stream.list(args),
    }),
  ];
}
