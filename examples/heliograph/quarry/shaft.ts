import { multiply, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ash,
  beacon,
  black,
  chalk,
  Draft,
  glass,
  iron,
  ochre,
  red,
  sides,
  teal,
  warning,
  zinc,
} from "./draft.ts";
import { ladder, rotor, sheave, walkway } from "./equipment.ts";
import { sign } from "./sign.ts";
import type { Yard } from "./yard.ts";

const radius = 13.16;
const axle = 152;
function frame() {
  const d = new Draft();
  d.block([-24, 0.31, 0], [142, 1.46, 91], iron);
  d.block([-35, 58, 26], [28, 6, 13], ash);
  d.block([0.41, 6.22, 0], [57.21, 11.64, 52.22], teal);
  d.block([0, 11.91, 0], [60.52, 2.41, 54.43], ash);
  d.block([-69, 17, 0], [46, 32.48, 74.31], chalk);
  d.block([-69, 32.66, 0], [49.33, 3.71, 77.37], ash);
  d.block([-69, 40, 0], [38, 15.77, 42.16], teal);
  d.block([-69, 44, 0], [39.73, 4.11, 43.86], glass);
  d.block([-69, 48.76, 0], [41.99, 2.34, 46.87], iron);
  for (const s of sides) {
    d.block([-69, 24, s * 37.23], [43.4, 7.21, 1.16], glass);
    d.block([-71, 7.21, s * 37.86], [18.63, 12.41, 2.42], ash);
    d.block([-71, 14.19, s * 38.76], [19.11, 3.01, 1.82], red);
    d.block([-73, 1, s * 39.32], [27.11, 1.21, 11.63], iron);
    d.block([0, 8.67, s * 26.58], [41.7, 4.62, 1.81], warning);
    d.beam([-52, 28, s * 26.42], [-1, 142, s * 15.97], 5.26, chalk);
    d.beam([36, 0.5, s * 26.42], [11, 144, s * 16.24], 4.31, red);
    d.block([-34, 81, s * 22.08], [8.01, 9.23, 6.61], red);
    for (const x of [-21.24, 21.24]) {
      d.block([x, 79.61, s * 14.73], [2.18, 139.91, 2.36], iron);
      d.block([x, 11.31, s * 14.73], [7.76, 12.69, 8.03], ochre);
    }
    d.block([0, 122.47, s * 21.66], [38.53, 21.31, 4.96], teal);
    d.block([0, 111.73, s * 20.11], [42.92, 3.76, 6.92], ash);
    d.block([0, 134.43, s * 20.11], [45.36, 4.71, 7.23], ochre);
    d.add(sign("Q-1", 9.21, chalk), [1, 1, 1], [0, 123.2, 24.191 * s], [0, s > 0 ? 0 : Math.PI, 0]);

    d.block([0, 141, s * 17.41], [50.31, 7.91, 6.94], chalk);
    d.beam([-19, 142, s * 18.11], [0, 152, s * 18.11], 4.72, ash);
    d.beam([19, 142, s * 18.11], [0, 152, s * 18.11], 4.72, ash);
    d.disc([0, 152, s * 18.16], 5.21, 7.1, red);
    d.disc([0, 152, s * 21.86], 3.93, 1.54, iron, 24);
    d.disc([0, 152, s * 22.79], 2.61, 0.91, ash, 18);
    d.disc([0, 152, s * 23.41], 1.54, 0.77, zinc, 10);
    d.block([-18, 154, s * 18.02], [1.23, 22.41, 1.16], iron);
    d.block([-18, 165.68, s * 18.02], [1.61, 1.86, 1.62], beacon);
    d.cable([-73, 45, s * 6.93], [-13, 159, s * 7.91], 0.451, 1.16, black);
  }
  for (const h of [42.33, 87.51, 136.42]) d.block([0, h, 0], [8.41, 3.32, 39.03], iron);
  return d.mesh();
}

function catwalks() {
  const d = new Draft();
  for (const s of sides) {
    for (let i = 0; i < 10; i++) {
      const p = (n: number): Vec3 => [n % 2 ? 20.91 : -20.91, 13.2 + n * 12.49, 14.73 * s];
      d.beam(p(i), p(i + 1), 1.16, iron);
    }
    for (let i = 0; i < 6; i++) {
      const p = (n: number): Vec3 => [
        n % 2 ? -20.83 : -51.44 + n * 8.26,
        29 + n * 18.86,
        (n % 2 ? 14.73 : 26.16 - n * 1.29) * s,
      ];
      d.beam(p(i), p(i + 1), 1.59, red);
    }
    for (const h of [41.26, 84.53, 111.57, 136.44]) {
      const z = s * (h > 100 ? 24.46 : 18.21);
      walkway(d, [-24.16, h, z], [23.45, h, z], 3.64);
      for (const x of [-21, 0, 21]) {
        d.block([x, h - 1.26, s * (Math.abs(z) - 2.12)], [2.43, 2.21, 7.76], ash);
        d.block([x, h - 1.53, z + 1.86 * s], [2.04, 0.72, 0.89], amber);
      }
    }
    ladder(d, 22.29, 15.38 * s, 14.51, 140.14);
    d.block([-68.53, 32.73, s * 37.47], [49.92, 0.84, 4.53], red);
    for (let i = 0; i < 12; i++) d.block([-89.23 + i * 3.71, 24, s * 37.96], [0.41, 8, 0.43], iron);
    for (let i = 0; i < 6; i++) {
      d.block([-84.21 + i * 5.82, 34.58, s * 30.32], [4.63, 0.71, 9.23], iron);
      d.block([-80.86 + i * 4.53, 50.53, s * 13.17], [2.42, 1.31, 12.81], ash);
    }
    d.block([-56.42, 28, s * 38.61], [3.19, 0.69, 1.1], amber);
    d.block([-82.43, 28, s * 38.61], [3.19, 0.69, 1.1], amber);
    d.cable([-67, 49.7, s * 17.81], [-16.61, 138.66, s * 17.91], 0.311, 2.99, black);
  }
  return d.mesh();
}
function skip() {
  const d = new Draft();
  d.block([0, 0, 0], [11.39, 14.86, 20.23], ochre);
  for (const e of sides) {
    d.block([0, 6.69, 9.87 * e], [12, 2.2, 2.11], iron);
    d.block([0, -5.68, 9.89 * e], [12, 3.38, 2.11], warning);
    d.block([5.68 * e, 0, 0], [1.37, 16.93, 22.43], ash);
    d.block([6.43 * e, 0.84, 0], [1.21, 10.73, 18.71], red);
    d.block([0, 5.87, 11.3 * e], [5.47, 0.91, 0.77], amber);
    d.disc([0, 8.21, e * 8.43], 1.76, 4.68, zinc, 12);
  }
  return d.mesh();
}

export function shaft(yard: Yard) {
  const base = transform(yard.ground(-202, 127), [0, -0.29, 0]);
  const root = { model: base };
  const pulleys = sides.map((s) =>
    rotor(multiply(base, transform([0, 0, 0], [0, 0, 0], 1.85)), [
      0,
      axle / 1.85,
      (s * 8.4) / 1.85,
    ]),
  );
  const skips = sides.map((s) => ({ model: multiply(base, transform([s * radius, 0, 0])) }));
  const lines = skips.map((skip) => ({ model: skip.model.slice() }));
  const wire = new Draft();
  for (const e of sides) wire.block([0, 0.5, e * 8.39], [0.63, 1, 0.63], black);
  yard.add(frame(), [root]);
  yard.add(catwalks(), [root], { range: 2680 });
  yard.add(sheave(), pulleys, { dynamic: true });
  yard.add(skip(), skips, { dynamic: true });
  yard.add(wire.mesh(), lines, { dynamic: true });
  return (time: number) => {
    const lift = 45.86 * Math.cos(time * 0.165);
    for (let i = 0; i < 2; i++) {
      pulleys[i].spin(lift / radius);
      const y = 72.13 + lift * sides[i];
      skips[i].model[13] = base[13] + y;
      lines[i].model[13] = base[13] + y + 7.54;
      lines[i].model[5] = axle - y - 7.54;
    }
  };
}
