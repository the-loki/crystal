import { operation, schema as s } from "@crystal/agent";
import type { AerialClouds } from "./aerial/index.ts";
import type { Aurora } from "./aurora/index.ts";
import type { CloudShadows } from "./clouds/shadows.ts";
import type { Atmosphere, SkyOptions } from "./index.ts";
import { pack, parameterBytes } from "./settings.ts";

const direction = s.vector(3, { minimum: -1, maximum: 1 });
const intensity = s.number({ minimum: 0, maximum: 256 });
const radius = s.number({ minimum: 0.0001, maximum: 0.1 });
const fraction = s.number({ minimum: 0, maximum: 1 });
const clouds = s.object({
  distance: s.optional(s.number({ minimum: 1000, maximum: 250000 })),
  convection: s.optional(fraction),
  storm: s.optional(fraction),
  flash: s.optional(
    s.object({
      position: s.vector(3, { minimum: -1e9, maximum: 1e9 }),
      radius: s.number({ minimum: 1, maximum: 250000 }),
      color: s.vector(3, { minimum: 0, maximum: 256 }),
    }),
  ),
  cirrus: s.optional(fraction),
  coverage: s.optional(fraction),
  base: s.optional(s.number({ minimum: 10, maximum: 32000 })),
  thickness: s.optional(s.number({ minimum: 10, maximum: 15000 })),
  scale: s.optional(s.number({ minimum: 0.05, maximum: 20 })),
  density: s.optional(s.number({ minimum: 0, maximum: 100 })),
  steps: s.optional(s.integer({ minimum: 4, maximum: 96 })),
  offset: s.optional(s.vector(2, { minimum: -1e6, maximum: 1e6 })),
  wind: s.optional(s.vector(2, { minimum: -1000, maximum: 1000 })),
});
const transit = s.object({
  progress: fraction,
  inclination: s.optional(s.number({ minimum: -Math.PI, maximum: Math.PI })),
});
const settings = s.object({
  upper: s.optional(intensity),
  horizon: s.optional(s.enum(["local", "planet"])),
  eclipse: s.optional(s.anyOf([s.boolean(), transit])),
  sunDirection: s.optional(direction),
  sunIntensity: s.optional(intensity),
  sunTint: s.optional(s.vector(3, { minimum: 0, maximum: 8 })),
  sunRadius: s.optional(radius),
  moonDirection: s.optional(direction),
  moonIntensity: s.optional(intensity),
  moonRadius: s.optional(radius),
  stars: s.optional(s.number({ minimum: 0, maximum: 20 })),
  rayleigh: s.optional(s.number({ minimum: 0, maximum: 8 })),
  mie: s.optional(s.number({ minimum: 0, maximum: 12 })),
  ozone: s.optional(s.number({ minimum: 0, maximum: 5 })),
  multipleScattering: s.optional(fraction),
  dustOpticalDepth: s.optional(s.number({ minimum: 0, maximum: 2 })),
  dustHeight: s.optional(s.number({ minimum: 250, maximum: 8000 })),
  anisotropy: s.optional(s.number({ minimum: -0.95, maximum: 0.95 })),
  ground: s.optional(s.vector(3, { minimum: 0, maximum: 1 })),
  clouds: s.optional(s.anyOf([s.boolean(), clouds])),
});

export function skyOperations(
  sky: Atmosphere,
  prefix = "sky",
  apply?: (options: SkyOptions) => void,
) {
  const index = s.integer({ minimum: 0 });
  const ops = [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect the sky, cloud allocation and update counters",
      input: s.object({}),
      run: () => sky.inspect(),
    }),
    operation({
      id: `${prefix}.sample`,
      permission: "debug",
      summary: "Read HDR radiance and cloud transmission at one panorama pixel",
      input: s.object({ x: index, y: index }),
      run: ({ x, y }) => sky.readPixel(x, y),
    }),
  ];
  if (apply)
    ops.push(
      operation({
        id: `${prefix}.set`,
        permission: "write",
        summary:
          "Replace weather overrides. A positive upper intensity requires hasLayer. Send {} to restore the scene.",
        input: settings,
        run(options) {
          pack(new Float32Array(parameterBytes / 4), options);
          if (options.upper && !sky.hasLayer) throw RangeError("Missing upper-sky texture");
          apply(options);
          return { scheduled: true };
        },
      }),
    );
  return ops;
}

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

export function aerialOperations(clouds: AerialClouds, prefix = "sky.aerial") {
  return [
    operation({
      id: `${prefix}.stats`,
      permission: "read",
      summary: "Inspect depth-composited cloud quality, graph attachment, rays and resident bytes",
      input: s.object({}),
      run: () => clouds.inspect(),
    }),
    operation({
      id: `${prefix}.set`,
      permission: "write",
      summary: "Adjust aerial cloud resolution and maximum ray steps independently of the panorama",
      input: s.object({
        mode: s.optional(s.enum(["off", "half", "full"])),
        steps: s.optional(s.integer({ minimum: 4, maximum: 96 })),
      }),
      run(options) {
        clouds.configure(options);
        return clouds.inspect().settings;
      },
    }),
  ];
}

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
      input: s.object({ strength: fraction }),
      run(options) {
        filter.configure(options);
        return { strength: options.strength };
      },
    }),
  ];
}
