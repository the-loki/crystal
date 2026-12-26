import { operation, schema as s } from "@crystal/agent";
import type { AmbientOcclusion, OcclusionOptions } from "./index.ts";

const controls = s.object({
  mode: s.optional(s.enum(["half", "full", "off"])),
  radius: s.optional(s.number({ minimum: 1e-5, maximum: 1e6 })),
  bias: s.optional(s.number({ minimum: 0, maximum: 0.8 })),
  intensity: s.optional(s.number({ minimum: 0, maximum: 4 })),
  maxPixels: s.optional(s.number({ minimum: 1, maximum: 512 })),
  slices: s.optional(s.integer({ minimum: 1, maximum: 8 })),
  steps: s.optional(s.integer({ minimum: 1, maximum: 12 })),
});
export function aoOperations(
  ao: AmbientOcclusion,
  prefix = "ao",
  apply?: (options: OcclusionOptions) => void,
) {
  const index = s.integer({ minimum: 0 });
  const ops = [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect ambient visibility resolution, samples, settings and memory",
      input: s.object({}),
      run: () => ao.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary: "Read one raw visibility texel before filtering, one means open sky",
      input: s.object({ x: index, y: index }),
      run: ({ x, y }) => ao.readPixel(x, y),
    }),
  ];
  if (apply)
    ops.push(
      operation({
        id: `${prefix}.set`,
        permission: "write",
        summary:
          "Replace the next frame's ambient occlusion overrides. Send {} for scene defaults.",
        input: controls,
        run(options) {
          apply(options);
          return { scheduled: true };
        },
      }),
    );
  return ops;
}
