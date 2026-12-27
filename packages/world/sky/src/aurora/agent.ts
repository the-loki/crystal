import { operation, schema as s } from "@crystal/agent";
import type { Aurora } from "./index.ts";

export function auroraOperations(layer: Aurora, prefix = "sky.aurora", invalidate?: () => void) {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect auroral direction, quality, update revisions and resident bytes",
      input: s.object({}),
      run: () => layer.inspect(),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary:
        "Change aurora heading clockwise from north in radians, arc distance in kilometres, speed and vertical integration steps",
      input: s.object({
        heading: s.optional(s.number({ minimum: -Math.PI, maximum: Math.PI })),
        offset: s.optional(s.number({ minimum: 12, maximum: 380 })),
        steps: s.optional(s.integer({ minimum: 12, maximum: 96 })),
        speed: s.optional(s.number({ minimum: 0, maximum: 16 })),
      }),
      run(options) {
        layer.configure(options);
        invalidate?.();
        return layer.inspect();
      },
    }),
  ];
}
