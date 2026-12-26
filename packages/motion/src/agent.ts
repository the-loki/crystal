import { operation, schema as s } from "@crystal/agent";
import type { MotionBlur } from "./index.ts";

export function motionOperations(blur: MotionBlur, prefix = "motion") {
  const pixel = s.integer({ minimum: 0 });
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Read shutter settings, motion dimensions, active frame and resident bytes.",
      input: s.object({}),
      run: () => blur.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary:
        "Read motion layer coverage, HDR color and, when available, display-pixel velocity and radius.",
      input: s.object({ x: pixel, y: pixel }),
      run: ({ x, y }) => blur.sample(x, y),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary:
        "Change motion settings. Use an odd sample count. Off or zero shutter releases the layer.",
      input: s.object({
        mode: s.optional(s.enum(["half", "full", "off"])),
        shutter: s.optional(s.number({ minimum: 0, maximum: 1 })),
        maxRadius: s.optional(s.number({ minimum: 1, maximum: 16 })),
        targetFps: s.optional(s.integer({ minimum: 0, maximum: 240 })),
        samples: s.optional(s.integer({ minimum: 5, maximum: 25 })),
      }),
      run: (settings) => {
        blur.configure(settings);
        return blur.inspect().settings;
      },
    }),
  ];
}
