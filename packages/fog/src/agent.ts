import { operation, schema as s } from "@crystal/agent";
import { validateShape } from "@crystal/volumes";
import type { Fog, FogOptions } from "./index.ts";
import { limit } from "./regions.ts";

function triple(minimum: number, maximum: number) {
  return s.vector(3, { minimum, maximum });
}

const position = triple(-1e11, 1e11);
const color = triple(0, 65504);
const positive = s.number({ minimum: 1e-6, maximum: 1e11 });
const direction = s.vector(4, { minimum: -1, maximum: 1 });
const shape = s.anyOf([
  s.object({ type: s.enum(["global"]) }),
  s.object({ type: s.enum(["sphere"]), center: position, radius: positive }),
  s.object({
    type: s.enum(["box"]),
    center: position,
    halfExtents: triple(1e-6, 1e11),
    rotation: s.optional(direction),
  }),
  s.object({ type: s.enum(["capsule"]), a: position, b: position, radius: positive }),
]);
const strength = s.number({ minimum: 0, maximum: 1e5 });
const layer = s.object({
  density: strength,
  falloff: s.optional(strength),
  height: s.optional(s.number({ minimum: -1e11, maximum: 1e11 })),
});
const noise = s.object({
  scale: triple(1e-6, 1e11),
  velocity: s.optional(position),
  offset: s.optional(position),
  amount: s.optional(s.number({ minimum: 0, maximum: 1 })),
});
const volume = s.object({
  shape,
  density: strength,
  blendRadius: s.optional(strength),
  weight: s.optional(s.number({ minimum: 0, maximum: 1 })),
  enabled: s.optional(s.boolean()),
  albedo: s.optional(triple(0, 1)),
  emission: s.optional(color),
  noise: s.optional(noise),
});
const settings = s.object({
  time: s.optional(s.number({ minimum: -1e12, maximum: 1e12 })),
  mode: s.optional(s.enum(["off", "height", "volume"])),
  color: s.optional(color),
  sky: s.optional(s.boolean()),
  sun: s.optional(strength),
  shadows: s.optional(s.boolean()),
  lights: s.optional(strength),
  lightRadius: s.optional(s.number({ minimum: 0.001, maximum: 1e5 })),
  anisotropy: s.optional(s.number({ minimum: -0.95, maximum: 0.95 })),
  start: s.optional(strength),
  distance: s.optional(strength),
  tileSize: s.optional(s.integer({ minimum: 4, maximum: 64 })),
  slices: s.optional(s.integer({ minimum: 4, maximum: 192 })),
  layers: s.optional(s.array(layer, { maxItems: 2 })),
  volumes: s.optional(s.array(volume, { maxItems: limit })),
});

export function fogOperations(fog: Fog, prefix = "fog", apply?: (options: FogOptions) => void) {
  const index = s.integer({ minimum: 0 });
  const ops = [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect fog mode, allocated grid resolution, bytes and active regions",
      input: s.object({}),
      run: () => fog.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary: "Read scattering and transmittance at a single froxel boundary, from z=0 to slices",
      input: s.object({ x: index, y: index, z: index }),
      run: ({ x, y, z }) => fog.readCell(x, y, z),
    }),
  ];
  if (apply)
    ops.push(
      operation({
        id: `${prefix}.set`,
        permission: "write",
        summary:
          "Replace the view's fog overrides for the next draw. Send {} to restore the scene.",
        input: settings,
        run(options) {
          if (Math.fround(options.start ?? 0) >= Math.fround(options.distance ?? 100))
            throw RangeError("Invalid fog range");
          for (const v of options.volumes ?? []) validateShape(v.shape);
          apply(options);
          return { scheduled: true };
        },
      }),
    );
  return ops;
}
