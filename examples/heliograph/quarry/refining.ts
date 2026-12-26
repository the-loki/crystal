import { cylinder, lathe, torus, type Vec2, type Vec3 } from "@crystal/geometry";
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
  half,
  iron,
  ochre,
  red,
  sides,
  tau,
  teal,
  warning,
  zinc,
} from "./draft.ts";
import { ladder } from "./equipment.ts";

function rail(d: Draft, r: number, y: number, n: number) {
  d.add(torus(r, 0.229, n, 5), ochre, [0, y + 1.96, 0]);
  d.add(torus(r, 0.167, n, 5), ochre, [0, y + 0.97, 0]);
  for (let i = 0; i < n; i += 2) {
    const a = (i * tau) / n;
    d.block([r * Math.cos(a), y + 1, r * Math.sin(a)], [0.263, 2.17, 0.263], ochre);
  }
}

export function silo() {
  const a = new Draft(),
    d = new Draft();
  a.drum([0, 1.16, 0], 30.61, 4.23, concrete, 24);
  a.add(cylinder(7.61, 26.52, 23.61, 32), ash, [0, 22.18, 0]);
  a.drum([0, 34, 0], 27.47, 3.12, red, 32);
  a.drum([0, 76.5, 0], 26.3, 81.77, alloy, 36);
  a.drum([0, 109.44, 0], 26.73, 15.41, enamel, 36);
  a.drum([0, 118.79, 0], 28.11, 3.64, ash, 36);
  a.add(cylinder(27.81, 10.26, 12.71, 36), chalk, [0, 126.45, 0]);
  a.drum([0, 135.79, 0], 10.76, 7.24, teal, 20);
  a.drum([0, 139.56, 0], 11.21, 1.04, iron, 20);
  for (let i = 0; i < 12; i++) {
    const angle = (i * tau) / 12;
    const at = (r: number, y: number): Vec3 => [r * Math.sin(angle), y, r * Math.cos(angle)];
    a.block(at(24, 16.84), [2.81, 33.58, 2.91], iron, [0, angle, 0]);
    d.block(at(26.4, 77), [1.04, 83.47, 0.89], zinc, [0, angle, 0]);
    d.beam(at(26.88, 120.34), at(8.42, 134.61), 0.71, iron);
    if (i % 4 === 2) a.block(at(25.32, 27.32), [4.74, 7.33, 4.43], warning, [0, angle, 0]);
  }
  for (const y of [46, 65, 85, 101]) {
    d.drum([0, y, 0], 26.92, 0.72, iron, 36);
    d.drum([0, y + 1.53, 0], 26.84, 0.481, teal, 36);
  }
  d.drum([0, 118.15, 0], 29.39, 1.57, iron, 36);
  rail(d, 28.92, 118.91, 36);
  d.drum([27.39, 57.71, 0], 1.28, 112.63, red, 10);
  ladder(d, -26.9, 0, 3.27, 121.53);
  for (const s of sides) {
    d.block([s * 24, 121.87, 15.51], [0.953, 6.56, 0.95], ash);
    d.block([s * 24, 125.66, 15.51], [1.23, 1.42, 1.21], amber);
  }
  return { base: a.mesh(), detail: d.mesh(), size: [64, 140, 64] as Vec3 };
}

export function stack() {
  const a = new Draft(),
    d = new Draft();
  a.drum([0, 2, 0], 21.86, 6, concrete, 20);
  a.add(cylinder(18.21, 13.81, 43.62, 20), enamel, [0, 25, 0]);
  a.drum([0, 46.93, 0], 15.47, 2.89, ash, 24);
  const r = (h: number) => 13.43 - (h - 48) * 0.027;
  for (let i = 0; i < 9; i++) {
    const y = 48 + i * 20;
    a.add(
      lathe(
        [
          [r(y), y],
          [r(y + 20), y + 20],
        ],
        24,
      ),
      i > 3 && i % 2 === 0 ? red : alloy,
    );
  }
  a.add(
    lathe(
      [
        [r(228), 227],
        [r(237), 237],
        [8.95, 237],
        [9.1, 240],
        [6.45, 240],
        [6.45, 225],
      ],
      32,
    ),
    ash,
  );
  a.drum([0, 225, 0], 6.59, 1.01, black, 20);
  for (const y of [48, 108, 168, 228]) {
    const outer = r(y) + 2.73;
    d.add(
      lathe(
        [
          [r(y) - 0.24, y - 0.53],
          [outer, y - 0.53],
          [outer, y + 0.53],
          [r(y) - 0.24, y + 0.53],
        ],
        28,
      ),
      iron,
    );
    rail(d, outer - 0.49, y + 0.51, 20);
    for (const s of sides) d.block([s * (outer - 1.52), y + 1.41, 0], [1.16, 1.79, 1.86], beacon);
  }
  for (const s of sides) {
    d.beam([0.72 * s, 8, 17.79], [0.72 * s, 48, 13.99], 0.366, ochre);
    d.beam([0.72 * s, 48, 13.99], [0.72 * s, 228, 8.86], 0.453, zinc);
    d.block([s * 13.28, 13.76, 0], [13.26, 14.84, 16.98], ash);
    d.drum([s * 16.73, 25.63, 0], 2.73, 11.35, iron, 14);
    d.block([s * 13.28, 28.64, 0], [5.48, 3.16, 5.36], red);
  }
  return { base: a.mesh(), detail: d.mesh(), size: [44, 240, 44] as Vec3 };
}

export function cooler() {
  const a = new Draft(),
    d = new Draft();
  a.drum([0, 4.27, 0], 74.63, 10.22, concrete, 48);
  a.drum([0, 14.27, 0], 64.39, 16.38, black, 40);
  a.drum([0, 25.74, 0], 68.44, 6.01, teal, 48);
  const r = (y: number) => 41.61 + 0.00264 * (y - 122) ** 2;
  const shape = Array.from({ length: 15 }, (_, i): Vec2 => [r(28 + i * 10), 28 + i * 10]);
  a.add(lathe(shape, 64), concrete);
  a.add(
    lathe(
      [
        [r(168), 166],
        [49.42, 169],
        [49.42, 174],
        [44.62, 174],
        [43.51, 167],
        [40.4, 129],
      ],
      48,
    ),
    ash,
  );
  a.drum([0, 125, 0], 40.53, 2.73, black, 48);
  for (let j = 0; j < 36; j++) {
    const angle = (j * tau) / 36;
    const at = (x: number, y: number, v = 0): Vec3 => [
      Math.sin(angle + v) * x,
      y,
      Math.cos(angle + v) * x,
    ];
    a.beam(at(71.27, 7), at(66.23, 26, 0.092), 2.52, iron);
    d.beam(at(71.27, 7), at(66.23, 26, -0.092), 2.53, zinc);
    if (j % 6 === 0) {
      a.block(at(48.57, 175.21), [2.16, 3.47, 2.42], beacon);
      a.block(at(70.47, 11.79), [10.4, 18.12, 9.81], red, [0, angle, 0]);
      d.block(at(75.37, 19.64), [7.96, 1.91, 1.03], amber, [0, angle, 0]);
    }
  }
  for (let i = 0; i < 4; i++) {
    const yaw = i * half;
    const p = (y: number): Vec3 => [
      (r(y) + 0.211) * Math.sin(yaw),
      y,
      (r(y) + 0.211) * Math.cos(yaw),
    ];
    for (let j = 0; j < 14; j++) d.beam(p(j * 10 + 28), p(j * 10 + 38), 1.16, ochre);
  }
  d.drum([0, 25.82, 0], 70.81, 1.08, iron, 48);
  rail(d, 69.87, 26.31, 48);
  return { base: a.mesh(), detail: d.mesh(), size: [150, 175, 150] as Vec3 };
}
