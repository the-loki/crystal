import { surface, transform, type Vec3 } from "@crystal/geometry";

import type { Yard } from "./yard.ts";

type Heap = readonly [
  x: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  yaw: number,
];
export const heaps: readonly Heap[] = [
  [-2421, -463, 204, 76, 183, -0.58],
  [-2328, -637, 263, 88, 207, 0.38],
  [-2498, -197, 261, 85, 151, -1.41],
  [-2336, -288, 126, 42, 113, -0.41],
  [-2181, -798, 232, 71, 147, -0.68],
  [2298, -830, 258, 83, 191, 0.26],
  [2409, -574, 217, 68, 185, -0.34],
  [2481, -376, 254, 77, 152, 1.24],
  [2576, -671, 152, 58, 184, 0.61],
  [2338, -1029, 201, 63, 162, -0.89],
  [1406, -2024, 257, 86, 213, 0.49],
  [1589, -1831, 256, 81, 168, -0.41],
  [1742, -1637, 240, 107, 281, -0.47],
  [1673, -1513, 188, 44, 139, -0.42],
  [1388, -1821, 193, 47, 107, 0.63],
  [-29, -309, 131, 27, 87, 0.58],
  [-137, -322, 122, 39, 93, 1.02],
  [243, 21, 129, 31, 90, -0.76],
  [159, 95, 96, 27, 71, 0.62],
  [309, 140, 106, 28, 72, -1.17],
  [1381, 1854, 234, 87, 197, -0.61],
  [1589, 1717, 214, 77, 169, 1.73],
  [1084, 2022, 288, 69, 172, 0.37],
];

export function heap() {
  return surface(
    39,
    31,
    (u, v) => {
      const x = v - 0.5,
        z = u - 0.5;
      const ledge = 0.028 * Math.sin(17 * x - 11 * z) + 0.021 * Math.sin(28 * z + 9 * x);
      const cracks = 0.019 * Math.sin(83 * x + 14 * z) + 0.024 * Math.cos(26 * x + 47 * z);
      const peak = Math.max(
        1.061 - 2.12 * Math.hypot(x - 0.046, z + 0.046),
        0.967 - 2.08 * Math.hypot(x + 0.142, z - 0.098),
        0.938 - 2.63 * Math.hypot(x - 0.183, z - 0.084),
      );
      const h = Math.min(0.946 + 0.021 * Math.sin(z * 39), peak + ledge) + cracks;
      const rim = 1 - 2 * Math.max(Math.abs(x), Math.abs(z));
      return [x, Math.min(h, rim * 2.27 - 0.085), z];
    },
    (u, v, [x, h, z]) => {
      const dust =
        0.72 +
        0.093 * Math.sin(11.34 * u + v * 22) +
        0.173 * (1 - Math.max(0, h)) +
        0.114 * Math.cos(x * 8.46 + z * 18.48);
      return [dust, dust, dust, Math.min(1, Math.max(0, h * 8))];
    },
  );
}
export function stock(yard: Yard) {
  const colors: Vec3[] = [
    [0.268, 0.085, 0.029],
    [0.118, 0.129, 0.127],
    [0.369, 0.167, 0.072],
    [0.162, 0.073, 0.048],
    [0.481, 0.337, 0.191],
  ];
  const mounds = heaps.map(([x, z, w, h, d, yaw], i) => ({
    model: transform(yard.ground(x, z), [0, yaw, 0], [w, h, d]),
    tint: colors[(i * 3 + Math.floor(i / 3)) % colors.length],
  }));
  yard.add(heap(), mounds, { variant: 1305 });
}
