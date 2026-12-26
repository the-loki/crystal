import type { Vec3 } from "@crystal/renderer";
import type { Region } from "@crystal/scenery/lighting";

// Open water and wet jade flank the player, gilt bronze reflects warm light from the far threshold.
function terrace(id: string, z: number, width: number, length: number, light: Vec3): Region {
  const rim = width * 0.91,
    dz = length * 0.89;
  const span: Vec3 = [rim * 2, 0, 0],
    depth: Vec3 = [0, 0, dz * 2];
  return {
    id,
    min: [-width, -4, z - length],
    max: [width, 13, z + length],
    fade: 3.5,
    samples: 5,
    patches: [
      {
        origin: [-rim, 0, z - dz],
        u: depth,
        v: [0, 8, 0],
        normal: [1, 0, 0],
        albedo: [0.12, 0.48, 0.45],
        irradiance: [1.1, 1.6, 1.45],
      },
      {
        origin: [rim, 0, z - dz],
        u: depth,
        v: [0, 7, 0],
        normal: [-1, 0, 0],
        albedo: [0.83, 0.46, 0.13],
        irradiance: light,
      },
      {
        origin: [-rim, -0.22, z - dz],
        u: span,
        v: depth,
        normal: [0, 1, 0],
        albedo: [0.12, 0.24, 0.26],
        irradiance: [1.4, 1.9, 2.2],
      },
      {
        origin: [-rim, 9.85, z - dz],
        u: span,
        v: depth,
        normal: [0, -1, 0],
        albedo: [0.35, 0.52, 0.47],
        irradiance: [0.51, 0.74, 0.81],
      },
      {
        origin: [-rim, 0, z + dz],
        u: span,
        v: [0, 14, 0],
        normal: [0, 0, -1],
        albedo: [0.67, 0.45, 0.18],
        irradiance: light,
      },
    ],
  };
}

export function templeLight() {
  return [
    terrace("vestibule", 1, 19, 19, [1.26, 0.92, 0.53]),
    terrace("span", 25.5, 7, 12.5, [1.07, 0.88, 0.59]),
    terrace("orrery", 54, 22, 22, [1.69, 1.1, 0.72]),
  ];
}
