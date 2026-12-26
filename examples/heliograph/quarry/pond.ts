import {
  lathe,
  multiply,
  plane,
  surface,
  transform,
  type Vec2,
  type Vec3,
} from "@crystal/geometry";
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
  sides,
  teal,
} from "./draft.ts";
import { walkway } from "./equipment.ts";
import type { Yard } from "./yard.ts";

type Basin = readonly [x: number, z: number, width: number, depth: number];
export const ponds: readonly Basin[] = [
  [-375, -8, 780, 370],
  [270, -41, 456, 304],
];
export const pits: readonly Basin[] = [
  [617, 24, 164, 164],
  [804, 24, 164, 164],
];
export const dykeYaw = 0.418;
const c = Math.cos(dykeYaw),
  s = Math.sin(dykeYaw);
export function shore(x: number, z: number): Vec2 {
  return [-932 + x * c + z * s, -2183 - x * s + z * c];
}

function bank() {
  const d = new Draft();
  for (const [x, z, w, h] of ponds) {
    for (const e of sides) {
      d.block([x, 3.11, z + e * (h * 0.5 - 10.61)], [w, 8.84, 21.31], concrete);
      d.block([x + e * (w * 0.5 - 10.72), 3, z], [21.44, 8.91, h - 41.13], concrete);
      d.block([x, 7.47, z + e * (h * 0.5 - 10.61)], [w - 1.74, 0.61, 14.84], ash);
      d.block([x + e * (w * 0.5 - 10.72), 7.42, z], [15.18, 0.59, h - 26.64], ash);
      d.block([x, 7.86, z + e * (h * 0.5 - 16.8)], [w - 24.4, 0.92, 0.95], chalk);
      d.block([x + e * (w * 0.5 - 16.83), 7.83, z], [0.991, 0.91, h - 31.84], ochre);
      for (let j = 0; j < 9; j++) {
        const px = x + w * (j / 9 - 0.442);
        const pz = z + e * (h / 2 - 17.21);
        d.block([px, 9.86, pz], [1.61, 5.13, 2.31], ash);
        d.block([px, 12.61, pz], [1.71, 1.22, 1.61], amber);
      }
    }
  }
  return d.mesh();
}

function banks(yard: Yard, base: Float32Array) {
  const [x, z, w, h] = ponds[0];
  const water = plane(1, 1);
  const ledge = surface(
    160,
    16,
    (u, v) => {
      const a = u * Math.PI * 2;
      const x = Math.cos(a),
        z = Math.sin(a);
      const bend = (q: number) => Math.sign(q) * Math.abs(q) ** 0.19;
      const dust = 1.43 * Math.sin(33 * a) + 0.72 * Math.cos(75 * a);
      const size = 0.475 + 0.074 * v;
      return [bend(x) * size, 7.13 * (1 - v * v) - 1.17 + v * dust, bend(z) * size];
    },
    (u, v) => [0.21 + 0.065 * u, 0.129 + 0.034 * v, 0.077],
  );
  const tint: Vec3 = [0.036, 0.239, 0.208];
  const surfaceModel = (x: number, z: number, w: number, h: number) =>
    multiply(base, transform([x, 4.89, z], [0, 0, 0], [w - 41, 1, h - 41]));
  const [a, b, p, q] = ponds[1];
  yard.add(
    water,
    [
      { model: surfaceModel(x, z, w, h), tint },
      { model: surfaceModel(a, b, p, q), tint: [0.089, 0.319, 0.282] },
    ],
    { variant: 1304, shadow: false },
  );
  yard.add(
    ledge,
    ponds.map(([x, z, w, h]) => ({
      model: multiply(base, transform([x, 0, z], [0, 0, 0], [w, 1, h])),
    })),
    { variant: 1303 },
  );
  yard.add(bank(), [{ model: base }]);
}

function clarifier() {
  const d = new Draft();
  d.drum([0, 3.31, 0], 81.59, 8.81, ash, 56);
  d.add(
    lathe(
      [
        [80.81, 7],
        [78.19, 27.76],
        [78.19, 30.14],
        [74.84, 30.14],
        [74.84, 19.41],
      ],
      72,
    ),
    concrete,
  );
  d.add(
    lathe(
      [
        [79, 24.17],
        [79, 26.43],
        [76, 26.43],
      ],
      72,
    ),
    teal,
  );
  d.drum([0, 22, 0], 74.91, 3.12, [0.072, 0.156, 0.151, 15 / 16], 64);
  d.drum([0, 26.17, 0], 8.73, 11.16, iron);
  d.drum([0, 33.21, 0], 7.52, 4.51, red);
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    const at = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    d.block(at(79.31, 15.72), [2.73, 19.12, 3.94], iron, [0, a, 0]);
    if (j % 4 === 0) d.block(at(77.97, 31.13), [1.86, 2.24, 1.63], amber);
  }
  return d.mesh();
}
function rake() {
  const d = new Draft();
  d.block([0, 35, 0], [150.61, 3.23, 4.71], red);
  for (const e of sides) {
    d.block([e * 71.3, 33.36, 0], [9.27, 5.14, 6.77], ochre);
    d.block([e * 61.3, 38.37, 0], [10.61, 4.76, 5.75], enamel);
    d.cable([0, 47, 0], [e * 68.41, 36.32, 0], 0.45, 0.74, black);
    for (let i = 0; i < 6; i++) d.block([e * (11 + i * 9.51), 27.4, 0], [1.73, 12.17, 1.56], iron);
  }
  d.drum([0, 41.39, 0], 2.93, 13.21, ash);
  d.drum([0, 48.44, 0], 1.73, 1.33, beacon);
  walkway(d, [-70, 36.71, 0], [70, 36.71, 0], 4.47);
  return d.mesh();
}
export function tailings(yard: Yard) {
  const root = transform(yard.ground(...shore(0, 0)), [0, dykeYaw, 0]);
  banks(yard, root);
  const tanks = pits.map(([x, z]) => ({ model: multiply(root, transform([x, 0, z])) }));
  const sweeps = tanks.map(({ model }) => ({ model: model.slice() }));
  yard.add(clarifier(), tanks);
  yard.add(rake(), sweeps, { dynamic: true });
  return (time: number) => {
    for (const [i, { model }] of sweeps.entries()) {
      const a = dykeYaw + time * 0.047 + i * 1.891;
      model[0] = model[10] = Math.cos(a);
      model[8] = Math.sin(a);
      model[2] = -model[8];
    }
  };
}
