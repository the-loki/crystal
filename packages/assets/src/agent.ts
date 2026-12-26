import { operation, schema as s } from "@crystal/agent";
import type { Assets } from "./index.ts";

export function assetOperations<T>(assets: Assets<T>, manage: readonly string[] = []) {
  const operations = [
    operation({
      id: "assets.stats",
      permission: "read",
      summary: "Inspect aggregate asset load, sharing, cancellation and cleanup counters",
      input: s.object({}),
      run: () => assets.stats(),
    }),
    operation({
      id: "assets.list",
      permission: "debug",
      summary:
        "List registered asset IDs, leases, declared costs, pending work and failure categories",
      input: s.object({
        after: s.optional(s.integer({ minimum: 0 })),
        limit: s.optional(s.integer({ minimum: 1, maximum: 128 })),
      }),
      run: (args) => assets.list(args),
    }),
  ];
  if (!manage.length) return operations;
  const input = s.object({ id: s.enum([...new Set(manage)]) });
  const actions = {
    prefetch: "Start one managed warmup of a registered asset",
    release: "Release a managed warmup without reclaiming any application leases",
    retry: "Retry a failed asset as a managed warmup",
  } as const;
  for (const action of ["prefetch", "release", "retry"] as const) {
    operations.push(
      operation({
        id: `assets.${action}`,
        permission: "write",
        summary: actions[action],
        input,
        run: ({ id }) => ({ changed: assets[action](id) }),
      }),
    );
  }
  return operations;
}
