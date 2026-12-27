import type { Vec3 } from "@crystal/geometry";
import {
  concrete,
  enamel,
  Frame,
  halfSpan,
  iron,
  ivory,
  model,
  mount,
  orange,
  roadHeight,
  sides,
  steel,
  type Yard,
} from "./alignment.ts";

export const cableEnd = 736;
export const saddle = mount + 4;
export const sag = 149;
export function height(u: number) {
  const reach = Math.abs(u);
  if (reach <= halfSpan) return saddle - sag * (1 - (u / halfSpan) ** 2);
  const t = (reach - halfSpan) / (cableEnd - halfSpan);
  return saddle - (saddle - roadHeight - 1) * t - 42 * t * (1 - t);
}

function anchor(f: Frame, x: number, side: number, sign: number) {
  const z = side * 32;
  f.hull(
    [
      [298, x, z, 37, 16],
      [423, x, z, 37, 16],
      [470, x, z, 31, 13],
      [492, x, z, 28, 11],
    ],
    concrete,
  );
  f.block([x, 480, z], [60, 7, 25], iron, 0.83);
  f.beam([x - 20 * sign, 504, z], [x + 6 * sign, 475, z], 17, 18, enamel);
  for (let j = 0; j < 3; j++)
    f.beam(
      [x - (19 - 7 * j) * sign, 506 - 7 * j, z],
      [x - (17 - 7 * j) * sign, 504 - 7 * j, z],
      18,
      19,
      j === 1 ? ivory : orange,
    );
}

function cable(f: Frame, side: number) {
  const points = (v: number, h: number): Vec3[] =>
    Array.from({ length: 185 }, (_, i) => {
      const u = (i - 92) * 8;
      return [u, height(u) + h, side * v];
    });
  f.pipe(points(30, 0), 1.54, ivory, 10);
  f.pipe(points(28.5, 2.9), 0.146, steel, 4);
  f.pipe(points(31.5, 2.9), 0.146, steel, 4);
  f.pipe(points(30, -1.93), 0.66, iron, 6);
  for (const sign of sides) anchor(f, cableEnd * sign, side, sign);
}

function saddleBand() {
  const f = new Frame();
  f.block([0, 0, 0], [1.77, 5, 4.42], iron, 0.41);
  f.block([0, -2.59, 0], [2.17, 1.46, 5.78], orange);
  for (const k of sides) f.block([0, 1.24, k * 1.5], [0.35, 3.67, 0.34], steel);
  return f.finish();
}

function socket() {
  const f = new Frame();
  f.block([0, -3, -3.4], [3.5, 3.1, 9.86], enamel);
  f.block([0, -2, -0.1], [3.2, 4.8, 3.66], iron);
  f.block([0, -0.19, 0], [3.46, 1.37, 3.94], orange);
  for (const k of sides) {
    f.drum([0, 1.28, k * 1.13], 0.64, 3.42, steel, 0.42, 6);
    f.beam([k * 0.76, -4.2, -0.26], [k * 0.76, -12.6, -8], 1.37, 1.36, steel);
  }
  return f.finish();
}
export function suspension(yard: Yard) {
  const main = new Frame(),
    stays = new Frame();
  const bands = [],
    links = [];
  for (const side of sides) {
    cable(main, side);
    for (let j = -44; j <= 44; j++) {
      const x = j * 16;
      if (Math.abs(Math.abs(x) - halfSpan) < 32) continue;
      const y = height(x);
      for (const k of sides)
        stays.drum(
          [x, (y + roadHeight) * 0.5, side * (30 + 1.13 * k)],
          0.262,
          y - roadHeight,
          steel,
          0.262,
          5,
        );
      bands.push(model(x, y, side * 30));
      links.push(model(x, roadHeight, side * 30, side < 0 ? Math.PI : 0));
    }
  }
  yard.add(main.finish());
  yard.add(stays.finish());
  yard.add(saddleBand(), bands, 1700, 4100);
  yard.add(socket(), links, 1700, 3600);
}

export function markers(yard: Yard) {
  const f = new Frame();
  for (const side of sides) {
    for (let x = -704; x <= 704; x += 32) {
      if (Math.abs(Math.abs(x) - halfSpan) < 28) continue;
      const y = height(x);
      f.block([x, y, side * 32.31], [1.53, 2.71, 0.59], ivory);
      f.block([x, y, side * 27.69], [1.53, 2.71, 0.59], ivory);
      f.block([x, 482.5, side * 31.95], [1.89, 0.71, 0.49], ivory);
      f.block([x, 478.12, side * 28.24], [12.44, 0.57, 0.48], ivory);
    }
    for (let j = 0; j < 2; j++) {
      const x = (j * 2 - 1) * halfSpan;
      f.block([x, 648.62, side * 51.87], [17.4, 0.92, 0.53], ivory);
      f.block([x, 653.66, side * 49.37], [17.4, 0.57, 0.74], ivory);
      f.block([x, 689, side * 45.61], [7.71, 0.76, 0.72], ivory);
    }
  }
  const row = yard.add(f.finish(), undefined, 1707, 6250);
  row.castShadow = false;
  return (progress: number) => {
    const signal = row.instances[0];
    if (signal.parameter === progress) return;
    signal.parameter = progress;
    row.revision++;
  };
}
