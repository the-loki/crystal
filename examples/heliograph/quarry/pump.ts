import { multiply, transform, tube, type Vec2, type Vec3 } from "@crystal/geometry";
import {
  alloy,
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
  solar,
  zinc,
} from "./draft.ts";
import { walkway } from "./equipment.ts";
import { dykeYaw, shore } from "./pond.ts";
import type { Yard } from "./yard.ts";

export const pylons: readonly Vec2[] = [
  [-748, -239],
  [-358, -239],
  [41, -239],
  [427, -239],
  [793, -239],
];
export const pump: Vec2 = [278, 176];

function mast() {
  const d = new Draft();
  for (const s of sides) {
    for (const e of sides) {
      d.block([13 * s, 1.21, 13 * e], [9.11, 5.41, 8.73], concrete);
      d.beam([13 * s, 3, 13 * e], [4.8 * s, 91, 4.8 * e], 1.71, iron);
    }
    for (let i = 0; i < 7; i++) {
      const p = (n: number): Vec3 => [
        (n % 2 ? 1 : -1) * (13 - 1.16 * n),
        3 + n * 12.44,
        s * (13 - 1.16 * n),
      ];
      const a = p(i),
        b = p(i + 1);
      d.beam(a, b, 0.971, red);
      d.beam([a[2], a[1], a[0]], [b[2], b[1], b[0]], 0.973, zinc);
    }
  }
  for (let i = 0; i < 3; i++) {
    const h = 62 + 13.61 * i;
    d.block([0, h, 0], [5.33, 1.87, 49.32 - i * 5], ash);
    for (const e of sides) {
      const z = (22.67 - i * 2.5) * e;
      d.beam([0, h - 9, 5 * e], [0, h, z], 1.09, iron);
      d.drum([0, h - 2.95, z], 0.869, 5.17, black, 8);
      d.drum([0, h - 4.94, z], 1.26, 1.26, ochre, 8);
    }
  }
  d.block([0, 92.6, 0], [8.36, 2.28, 8.36], red);
  d.drum([0, 94.31, 0], 1.49, 2.83, beacon, 8);
  return d.mesh();
}
function highLine() {
  const d = new Draft();
  for (let i = 0; i < 3; i++) {
    const y = 57.03 + 13.61 * i;
    const z = 22.67 - i * 2.5;
    for (const e of sides)
      d.cable([0, y, z * e], [400, y, z * e], 0.248, 14.58 + i * 2.73, ash, 24);
  }
  return d.mesh();
}

function pumphouse() {
  const d = new Draft();
  const [x, z] = pump;
  d.block([x, 0.71, z], [219.21, 3.42, 108.74], concrete);
  d.block([x, 20, z], [186, 36.21, 75.13], alloy);
  d.block([x, 31, z], [190.41, 8.11, 78.29], ribbon);
  d.block([x, 39, z], [198.43, 3.96, 82.61], enamel);
  d.block([x + 51, 44, z], [56.2, 17.81, 71.78], red);
  d.block([x + 51, 49, z], [58.86, 5.74, 73.63], ribbon);
  d.block([x + 51, 54, z], [63.68, 4.26, 75.9], iron);
  d.block([x + 69, 66, z + 19], [1.32, 23.73, 1.41], zinc);
  d.block([x + 69, 78, z + 19], [2.29, 2.71, 2.22], beacon);
  for (let i = 0; i < 6; i++) {
    const px = x + i * 30.21 - 76;
    d.block([px, 17, z + 37.94], [18.43, 27.28, 6.54], enamel);
    d.block([px, 29.61, z + 41.64], [11.58, 0.98, 1.94], amber);
    d.drum([px, 15.19, z - 49], 8.91, 28.21, ash, 20);
    d.drum([px, 26.77, z - 49], 9.87, 4.47, ochre, 20);
    d.drum([px, 31.17, z - 49], 5.99, 4.73, iron, 16);
    d.add(
      tube(
        [
          [px, 21, z - 24],
          [px, 21, z - 49],
          [px, 16, z - 56],
          [px, 16, z - 89],
          [px, 14, z - 92],
          [px, 3, z - 92],
        ],
        3.28,
        12,
      ),
      i % 2 ? iron : red,
    );
    if (i < 3) d.block([px, 43, z], [27.7, 1.63, 61.45], solar, [0, 0, 0.116]);
  }
  for (const e of sides) {
    d.add(
      tube(
        [
          [x + 87, 19, z + e * 4],
          [534, 19, z + e * 4],
          [568, 19, z - 21 + e * 4],
          [617, 19, 63 + e * 4],
        ],
        3.73,
        12,
      ),
      e > 0 ? red : iron,
    );
  }
  for (const px of [434, 526, 582]) {
    const pz = px === 582 ? 127 : z;
    d.block([px, 8.61, pz], [7.24, 16.47, 18.22], concrete);
    d.block([px, 16.43, pz], [10.42, 2.51, 21.81], ash);
  }
  return d.mesh();
}
function pier() {
  const d = new Draft();
  for (const x of [-641, -372, -107, 112, 417]) {
    const z = x < 0 ? -193 : -187;
    d.block([x, 7.46, z + 89], [9.33, 2.83, 168.86], iron);
    walkway(d, [x, 9.17, z + 4], [x, 9.17, z + 169], 7.34);
    for (let n = 0; n < 5; n++)
      d.block([x, 4.63, z + 32 + n * 32.4], [12.27, 8.68, 6.41], concrete);
    d.block([x, 8.71, z + 158], [29.26, 6.26, 26.12], ash);
    d.block([x, 16.84, z + 158], [22.38, 12.18, 22.67], enamel);
    d.block([x, 19.28, z + 158], [22.96, 4.92, 23.14], ribbon);
    d.block([x, 23.97, z + 158], [25.21, 2.54, 25.61], chalk);
    d.drum([x + 6.21, 26.31, z + 158], 1.44, 3.21, beacon, 8);
  }
  return d.mesh();
}
export function pumping(yard: Yard) {
  const root = transform(yard.ground(...shore(0, 0)), [0, dykeYaw, 0]);
  const poles = pylons.map(([x, z]) => ({ model: multiply(root, transform([x, 0, z])) }));
  const lines = pylons.slice(0, -1).map(([x, z], i) => ({
    model: multiply(root, transform([x, 0, z], [0, 0, 0], [(pylons[i + 1][0] - x) / 400, 1, 1])),
  }));
  yard.add(mast(), poles);
  yard.add(highLine(), lines, { range: 4350 });
  yard.add(pumphouse(), [{ model: root }]);
  yard.add(pier(), [{ model: root }], { range: 4720 });
}
