import { operation, schema as s } from "@crystal/agent";
import type { CloudShadows } from "./shadows.ts";

export function cloudShadowOperations(filter: CloudShadows, prefix = "sky.shadows") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect the cloud projection, steps and memory used for sunlight transmission",
      input: s.object({}),
      run: () => filter.inspect(),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary: "Set the amount of direct sunlight filtered by clouds. Zero disables projection.",
      input: s.object({ strength: s.number({ minimum: 0, maximum: 1 }) }),
      run(options) {
        filter.configure(options);
        return { strength: options.strength };
      },
    }),
  ];
}
