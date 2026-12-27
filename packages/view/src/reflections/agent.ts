import { operation, schema as s } from "@crystal/agent";
import type { Reflections } from "./index.ts";

const pixel = s.integer({ minimum: 0 });

export function reflectionOperations(effect: Reflections, prefix = "reflections") {
  return [
    operation({
      id: `${prefix}.stats`,
      summary: "Read reflection settings, ray dimensions, hierarchy and resident bytes",
      permission: "read",
      input: s.object({}),
      run: () => effect.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      summary: "Inspect confidence and signed HDR change at one source pixel before upsampling",
      permission: "debug",
      input: s.object({ x: pixel, y: pixel }),
      run: ({ x, y }) => effect.sample(x, y),
    }),
    operation({
      id: `${prefix}.set`,
      summary: "Replace screen reflection quality and traversal settings for the next draw",
      permission: "write",
      input: s.object({
        mode: s.optional(s.enum(["full", "half", "off"])),
        distance: s.optional(s.number({ minimum: 0.01, maximum: 1e6 })),
        thickness: s.optional(s.number({ minimum: 0.0001, maximum: 1e4 })),
        maxRoughness: s.optional(s.number({ minimum: 0.07, maximum: 1 })),
        strength: s.optional(s.number({ minimum: 0, maximum: 1 })),
        steps: s.optional(s.integer({ minimum: 4, maximum: 512 })),
        edge: s.optional(s.number({ minimum: 0.001, maximum: 0.5 })),
      }),
      run(options) {
        effect.configure(options);
        return effect.inspect().settings;
      },
    }),
  ];
}
