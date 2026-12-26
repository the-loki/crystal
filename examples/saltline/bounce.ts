import type { Vec3 } from "@crystal/renderer";
import type { Region } from "@crystal/scenery/lighting";
import { gallery } from "./gallery.ts";
import { road } from "./road.ts";

// The gallery's west face opens onto the sea. The vaulted ceiling returns warm stone light.
function section(d: number, i: number): Region {
  const { x, y, z, yaw, grade } = road(d);
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  const start = (lane: number, h: number): Vec3 => [
    x + c * lane - s * 18,
    y + h - grade * 18,
    z - s * lane - c * 18,
  ];
  const along: Vec3 = [36 * s, 36 * grade, 36 * c];
  const fade = 3.6;
  return {
    id: `arcade-${i + 1}`,
    min: [x - 22, y - 5, z - 21],
    max: [x + 22, y + 15, z + 21],
    fade,
    samples: 4,
    patches: [
      {
        origin: start(9.82, 0.12),
        u: along,
        v: [0, 8.3, 0],
        normal: [-c, 0, s],
        albedo: [0.72, 0.35, 0.16],
        irradiance: [4.1, 3.5, 2.7],
      },
      {
        origin: start(-10.25, 0.9),
        u: along,
        v: [0, 6.4, 0],
        normal: [c, 0, -s],
        albedo: [0.15, 0.42, 0.67],
        irradiance: [1.55, 2.4, 2.66],
      },
      {
        origin: start(-9.2, 10.2),
        u: along,
        v: [18.4 * c, 0, -18.4 * s],
        normal: [grade * s, -1, grade * c],
        albedo: [0.87, 0.56, 0.37],
        irradiance: [1.52, 1.35, 1.1],
      },
      {
        origin: start(-9, -0.32),
        u: along,
        v: [18 * c, 0, -18 * s],
        normal: [-grade * s, 1, -grade * c],
        albedo: [0.19, 0.16, 0.13],
        irradiance: [1.1, 0.97, 0.96],
      },
    ],
  };
}

export function arcadeLight() {
  const count = 6;
  const length = (gallery.end - gallery.start) / count;
  return Array.from({ length: count }, (_, i) => section(gallery.start + (i + 0.5) * length, i));
}
