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
  roadHeight,
  sides,
  signal,
  steel,
  world,
  type Yard,
} from "./alignment.ts";

function wheels(f: Frame, x: number, r: number) {
  for (const side of sides) {
    f.drum([x, r, side * 1.03], r, 0.53, coal, r, 10, axial);
    f.drum([x, r, side * 1.31], r * 0.64, 0.1, steel, r * 0.55, 8, axial);
  }
}
function cab(f: Frame, front: number) {
  f.hull(
    [
      [0.91, front, 0, 1.69, 1.2],
      [2.46, front, 0, 1.69, 1.27],
      [3.03, front - 0.31, 0, 1.38, 1.21],
    ],
    signal,
  );
  f.hull(
    [
      [2.09, front, 0, 1.74, 1.31],
      [3.12, front - 0.338, 0, 1.4, 1.23],
    ],
    glass,
  );
  f.block([front - 0.32, 3.18, 0], [2.93, 0.24, 2.58], ivory, 0.1);
  f.block([front + 1.43, 1.21, 0], [0.86, 0.37, 2.61], iron);
  f.block([front + 1.69, 1.73, 0], [0.067, 0.63, 1.45], steel);
  for (const side of sides) {
    f.block([front + 1.85, 1.23, side * 0.925], [0.16, 0.21, 0.48], frost);
    f.block([front + 0.81, 2.53, side * 1.38], [0.38, 0.59, 0.24], iron);
    f.block([front - 0.19, 3.372, side * 0.71], [0.194, 0.24, 0.51], amber);
  }
}
function freighter() {
  const f = new Frame();
  f.block([0, 0.91, 0], [15.03, 0.56, 2.31], iron);
  for (const x of [-6.21, -4.59, -3.01, 2.73, 4.24, 6.36]) wheels(f, x, 0.611);
  cab(f, 5.79);
  f.block([-1.67, 2.62, 0], [11.42, 2.89, 2.59], enamel, 0.132);
  for (const s of sides) {
    for (let j = 0; j < 15; j++)
      f.block([3.39 - 0.71 * j, 2.66, 1.302 * s], [0.213, 2.56, 0.17], steel);
    f.block([-1.66, 3.96, 1.283 * s], [11.6, 0.24, 0.26], orange);
    f.block([-1.66, 1.33, 1.283 * s], [11.6, 0.28, 0.23], ivory);
    f.block([-7.51, 0.96, 0.97 * s], [0.18, 0.31, 0.48], amber);
  }
  return f.finish();
}
function service() {
  const f = new Frame();
  f.block([0, 0.71, 0], [6.47, 0.7, 2.36], iron, 0.18);
  f.block([0.08, 1.26, 0], [6.33, 0.81, 2.59], ceramic, 0.18);
  f.hull(
    [
      [1.48, -0.29, 0, 2.53, 1.28],
      [2.29, -0.65, 0, 1.72, 1.07],
    ],
    glass,
  );
  f.block([-0.61, 2.34, 0], [3.42, 0.28, 2.21], ivory, 0.09);
  f.block([-0.72, 2.63, 0], [2.84, 0.27, 1.73], steel);
  for (const x of [-2.18, 2.19]) wheels(f, x, 0.493);
  for (const k of sides) {
    f.block([3.16, 1.32, k * 0.77], [0.22, 0.27, 0.74], frost);
    f.block([-3.13, 1.4, k * 1.04], [0.28, 0.32, 0.4], amber);
    f.block([0, 1.3, k * 1.29], [5.68, 0.38, 0.14], orange);
    f.block([0.17, 2.86, 0.68 * k], [0.53, 0.27, 0.58], signal);
  }
  return f.finish();
}

function convoy(yard: Yard, heavy: boolean) {
  const offsets = heavy
    ? [0, 65, 124, 465, 542, 911, 969, 1030, 1180, 1461]
    : [0, 300, 448, 615, 1072, 1145, 1520, 1623];
  const cars = sides.flatMap((dir) =>
    offsets.map((start, j) => {
      const lane = heavy ? 3 : j % 2;
      const z = dir * (5.125 + 4.25 * lane);
      const speed = heavy ? 19.73 : lane ? 25.81 : 34.27;
      const phase = start + 874 + 131 * dir;
      return { dir, z, speed, phase, model: model(0, roadHeight, z, dir < 0 ? Math.PI : 0) };
    }),
  );
  const row = yard.add(
    heavy ? freighter() : service(),
    cars.map((item) => item.model),
    1702,
    3250,
  );
  return (time: number) => {
    for (const { dir, z, speed, phase, model: m } of cars) {
      const distance = phase + (time - 18) * speed;
      const u = dir * (distance - Math.floor(distance / 1760) * 1760 - 880);
      const [x, , w] = world(u, 0, z);
      m[12] = x;
      m[14] = w;
    }
    row.revision++;
  };
}
export function traffic(yard: Yard) {
  const freight = convoy(yard, true),
    local = convoy(yard, false);
  let last = NaN;
  return (time: number) => {
    if (last === time) return;
    last = time;
    freight(time);
    local(time);
  };
}
