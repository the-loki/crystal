import { transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ash,
  beacon,
  black,
  chalk,
  concrete,
  Draft,
  enamel,
  iron,
  ochre,
  red,
  ribbon,
  sides,
  warning,
} from "./draft.ts";
import { heaps } from "./stock.ts";
import type { Yard } from "./yard.ts";

export const stackers = [
  [-2180, -434, 0],
  [2180, -553, 6],
  [1939, -1526, 12],
  [1151, 1928, 20],
  [127, -361, 15],
] as const;

export function stackerPose(x: number, z: number, index: number) {
  const [u, v, , height] = heaps[index];
  const length = Math.hypot(x - u, z - v);
  const yaw = Math.atan2(u - x, v - z);
  const scale = (height + Math.min(18.2, height * 0.231)) / 100;
  return { length, yaw, scale };
}
function reclaim() {
  const d = new Draft();
  d.block([0, 1.39, 0], [77.4, 4.32, 81.63], concrete);
  d.block([0, 14.27, 0], [55.92, 25.11, 59.81], enamel);
  d.block([0, 20, 0], [57.22, 7, 60.38], ribbon);
  d.block([0, 28, 0], [62.74, 4.11, 69.14], iron);
  d.drum([0, 32, 0], 27, 6.55, ochre);
  d.block([0, 41.76, 0], [36.81, 13.57, 47.45], ash);
  d.block([0, 56.4, -11.61], [33.14, 18.53, 31.11], red);
  d.block([0, 60.5, -11.61], [34.77, 6.97, 32.84], ribbon);
  d.beam([0, 47, 0], [0, 108, 220], 13.17, ash, 8.67);
  d.beam([0, 50.26, 0], [0, 111.26, 220], 9.11, [0.136, 0.061, 0.025, 8 / 16], 2.87);
  d.block([0, 107.8, 220], [21.38, 22.06, 27.51], iron);
  d.block([0, 98.61, 220], [21.47, 6.48, 27.67], warning);
  d.block([0, 119, 220], [24.41, 2.83, 28.71], ochre);
  d.block([0, 123.64, -5.23], [27.26, 6.66, 8.97], iron);
  for (const s of sides) {
    d.beam([23 * s, 28.27, -21.13], [9 * s, 123.64, -5.23], 4.76, chalk);
    d.beam([21 * s, 28.27, 21.14], [9 * s, 123.64, -5.23], 4.77, red);
    d.beam([9 * s, 43, 0], [9 * s, 104, 220], 3.24, ochre);
    d.beam([9 * s, 58, 0], [9 * s, 119, 220], 2.61, chalk);
    d.cable([9 * s, 123, -5], [9 * s, 111.4, 198], 0.831, 2.37);
    d.cable([9 * s, 123, -5], [9 * s, 85.58, 104], 0.743, 2.13, black);
    d.block([9 * s, 128.6, -5.12], [2.51, 3.86, 3.23], beacon);
    d.block([9 * s, 121.36, 221], [1.94, 1.86, 2.23], amber);
    for (let i = 0; i < 18; i++) {
      const pt = (j: number): Vec3 => [9 * s, 43 + (61 * j) / 18 + 15 * (j % 2), (220 * j) / 18];
      d.beam(pt(i), pt(i + 1), 1.39, iron);
    }
  }
  return d.mesh();
}
export function plantStockyards(yard: Yard) {
  const frames = stackers.map(([x, z, i]) => {
    const { yaw, scale, length } = stackerPose(x, z, i);
    return {
      model: transform(yard.ground(x, z), [0, yaw, 0], [Math.sqrt(scale), scale, length / 220]),
    };
  });
  yard.add(reclaim(), frames);
}
