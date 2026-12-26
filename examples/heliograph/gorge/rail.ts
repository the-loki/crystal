import {
  amber,
  axial,
  ceramic,
  coal,
  enamel,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  model,
  orange,
  sides,
  signal,
  steel,
  tau,
  world,
  type Yard,
} from "./alignment.ts";
import { railLevel, railway } from "./lanes.ts";

function trucks(f: Frame) {
  f.block([0, 0.79, 0], [20.49, 0.71, 3.37], coal);
  for (const k of sides) {
    f.block([7.72 * k, 0.59, 0], [4.34, 0.71, 2.29], iron);
    for (const side of sides) {
      const z = side * 1.38;
      f.block([7.72 * k, 0.77, z], [4.21, 0.59, 0.7], steel, 0.11);
      for (const x of [6.38 * k, 9.06 * k]) {
        f.drum([x, 0.49, z], 0.49, 0.47, coal, 0.49, 12, axial);
        f.drum([x, 0.49, side * 1.69], 0.319, 0.21, steel, 0.24, 8, axial);
      }
    }
  }
}

function carriage(f: Frame) {
  f.block([0, 2.69, 0], [23.08, 3.69, 3.86], ivory, 0.45);
  f.block([0, 1.83, 0], [23.22, 1.38, 3.9], enamel, 0.24);
  f.block([0, 2.51, 0], [22.96, 0.17, 3.96], orange);
  f.block([0, 4.69, 0], [16.2, 0.41, 3.17], steel, 0.16);
  f.block([0, 4.91, 0], [16.42, 0.26, 2.96], ceramic, 0.11);
  for (const side of sides) {
    f.block([0, 3.4, side * 1.934], [20.23, 1.33, 0.12], glass);
    f.block([0, 1.23, side * 1.84], [21.41, 0.29, 0.17], iron);
    f.block([side * 11.62, 2.48, 0], [0.74, 3.18, 3.21], iron, 0.24);
    for (let n = -3; n <= 3; n++) {
      f.block([n * 2.34, 3.47, side * 2], [1.93, 0.951, 0.15], [0.132, 0.353, 0.382, 0.4], 0.07);
      f.block([n * 2.34, 3.93, side * 2.04], [1.87, 0.05, 0.1], amber);
    }
    for (const s of sides) {
      f.block([9.46 * s, 2.76, side * 2.02], [1.77, 2.83, 0.17], signal, 0.08);
      f.block([9.46 * s, 3.36, side * 2.12], [1.25, 1.31, 0.14], glass, 0.065);
    }
  }
}

function engine(f: Frame) {
  f.hull(
    [
      [0.84, -1.42, 0, 10.31, 1.64],
      [1.62, -0.39, 0, 11.35, 1.97],
      [2.14, 0.03, 0, 11.87, 2.02],
      [2.68, -1.11, 0, 10.64, 2.01],
      [3.72, -2.37, 0, 9.41, 1.91],
      [4.55, -3.96, 0, 7.69, 1.61],
    ],
    signal,
  );
  f.hull(
    [
      [1.1, -0.5, 0, 11.11, 1.91],
      [1.97, -0.02, 0, 11.92, 2.08],
    ],
    iron,
  );
  f.hull(
    [
      [2.84, -1.18, 0, 10.56, 2.06],
      [3.17, -1.67, 0, 10.18, 2.03],
      [4.04, -2.85, 0, 8.97, 1.87],
    ],
    glass,
  );
  f.hull(
    [
      [4.03, -2.86, 0, 9.04, 1.91],
      [4.63, -3.9, 0, 7.71, 1.7],
    ],
    ivory,
  );
  f.block([11.76, 2.17, 0], [0.38, 0.18, 2.73], iron, 0.066);
  f.block([11.69, 1.58, 0], [0.68, 0.42, 1.47], coal, 0.17);
  f.block([11.98, 1.56, 0], [0.19, 0.21, 1.39], steel, 0.078);
  f.beam([6.13, 4.036, 0], [9.43, 2.817, 0], 0.091, 0.097, iron);
  f.block([-11.69, 2.5, 0], [0.72, 3.16, 3.33], iron, 0.17);
  f.block([-4, 4.6, 0], [12.89, 0.48, 3.11], enamel, 0.17);
  for (const side of sides) {
    f.block([10.98, 2.21, side * 1.24], [1.78, 0.341, 0.833], iron, 0.123);
    f.block([11.39, 2.251, side * 1.27], [0.991, 0.222, 0.613], frost, 0.099);
    f.block([11.97, 1.928, side * 1.19], [0.11, 0.17, 0.316], amber);
    f.beam([6.91, 3.788, 1.24 * side], [9.47, 2.822, 0.59 * side], 0.082, 0.071, iron);
    f.block([-3.77, 2.82, side * 2.016], [15.31, 2.49, 0.29], orange, 0.1);
    for (let j = 0; j < 9; j++)
      f.block([-8 + j * 1.1, 3.32, side * 2.2], [0.771, 1.26, 0.23], iron);
    f.block([1.88, 3.12, side * 2.19], [1.55, 1.59, 0.24], ivory, 0.11);
  }
  f.block([-3.63, 4.97, 0], [5.43, 0.38, 2.27], steel);
  f.beam([-4.27, 5.1, 0], [-0.58, 6.92, 0], 0.18, 0.14, iron);
  f.beam([-0.58, 6.92, 0], [-4.16, 8.03, 0], 0.18, 0.14, iron);
  f.block([-4.16, 8.09, 0], [0.36, 0.2, 3.1], steel);
}

function body(cab: boolean) {
  const f = new Frame();
  trucks(f);
  if (cab) engine(f);
  else carriage(f);
  return f.finish();
}

export function rail(yard: Yard) {
  const cabs: Float32Array[] = [],
    coaches: Float32Array[] = [];
  const trains = sides.map((dir) => {
    const z = -dir * railway;
    const place = (sign: number) => model(0, railLevel, z, sign > 0 ? 0 : tau * 0.5);
    const models = Array.from({ length: 12 }, (_, i) => place(i === 11 ? -dir : dir));
    cabs.push(models[0], models[11]);
    coaches.push(...models.slice(1, -1));
    return (time: number) => {
      // Wrap the consist only once the trailing cab is behind the portal.
      const phase = (time - 18) * (dir > 0 ? 52 : 47) + 1090;
      const center = phase - Math.floor(phase / 2112) * 2112 - 1056;
      for (const [i, m] of models.entries()) {
        const [x, , w] = world((center + (5.5 - i) * 24) * dir, 0, z);
        m[12] = x;
        m[14] = w;
      }
    };
  });
  const cab = yard.add(body(true), cabs, 1701, 5100);
  const cars = yard.add(body(false), coaches, 1701, 5100);
  let last = NaN;
  return (time: number) => {
    if (last === time) return;
    for (const move of trains) move(time);
    cab.revision++;
    cars.revision++;
    last = time;
  };
}
