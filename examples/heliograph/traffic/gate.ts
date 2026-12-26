import { transform, type Vec3 } from "@crystal/geometry";
import { stack } from "./depot.ts";
import {
  amber,
  axial,
  ceramic,
  coal,
  cobalt,
  concrete,
  Frame,
  frost,
  gate,
  iron,
  ivory,
  type Landing,
  orange,
  petrol,
  sides,
  steel,
  vermilion,
  windowpane,
  yellow,
} from "./routes.ts";
import { generators } from "./wind.ts";
export const gateDeck = 271;

function tower(f: Frame, d: number) {
  const x = 96 * d;
  // A split foot straddles each side loading ramp.
  f.hull(
    [
      [-25, x, 0, 45, 75],
      [2, x, 0, 45, 75],
      [8, x, 0, 41, 69],
    ],
    concrete,
    0.32,
  );
  for (const k of sides) {
    f.hull(
      [
        [5, x, k * 42, 29, 24],
        [26, x - 4 * d, k * 39, 28, 23],
        [41, x - 6 * d, k * 31, 22, 17],
      ],
      petrol,
    );
    f.block([x, 19, k * 61], [44, 21, 13], steel, 2.3);
    f.block([x, 24, k * 67], [42, 6.06, 3.76], windowpane);
    f.block([x, 29, k * 66], [48, 3.07, 8.92], ivory);
    f.beam([x - 18 * d, 29, k * 36], [x - 30 * d, 156, k * 12], 12.68, 9.42, steel);
    f.beam([x - 20 * d, 29, k * 36], [x - 32 * d, 156, k * 12], 11.81, 6.25, ivory);
    f.beam([x + 14 * d, 34, k * 38], [x + 4 * d, 162, k * 17], 15.34, 16.44, orange);
    f.beam([x + 18 * d, 31, k * 37], [x + 8 * d, 161, k * 16], 12.51, 9.81, iron);
    f.beam([x + 20 * d, 37, k * 29], [x + 64 * d, 5, k * 53], 9.56, 11.86, petrol);
    for (let i = 0; i < 5; i++) {
      const y = 38 + 23 * i;
      f.beam(
        [x - d * (19 + i * 2), y, k * (34 - 4 * i)],
        [x + d * (12 - i * 2), y + 23, k * (32 - 4 * i)],
        8.13,
        5.08,
        ceramic,
      );
      f.block([x - d * (5 + i * 2), y, k * (36 - 4 * i)], [48.48, 3.28, 17.43], iron);
      f.block(
        [x - d * (8 + i * 2), y, k * (45 - 4 * i)],
        [27.61, 2.43, 1.87],
        i % 2 ? amber : yellow,
      );
    }
    for (let i = 0; i < 3; i++) {
      const u = x - (19 + 4.9 * i) * d;
      for (const v of sides)
        f.beam([u, 107.8 + v * 10.2, 36 * k], [u - 5.41 * d, 107.8, 36 * k], 1.71, 2.13, frost);
    }
    f.block([x - 19 * d, 108, 33 * k], [24, 28, 5.41], petrol, 2.15);
    f.block([x - 8 * d, 148, k * 24], [56, 18, 23], iron, 2.51);
    f.block([x - 8 * d, 147, k * 35], [51, 8.38, 3.2], windowpane);
    f.block([x - 8 * d, 153, k * 34], [58, 5, 7.4], ivory);
  }
  f.hull(
    [
      [147, x - 8 * d, 0, 28, 26],
      [169, x - 7 * d, 0, 31, 28],
      [181, x - 4 * d, 0, 27, 26],
    ],
    orange,
    0.61,
  );
  f.block([x - 4 * d, 179, 0], [44, 9.54, 47.38], petrol, 3.18);
  f.block([x - 4 * d, 185, 0], [36, 7.38, 42.34], ivory, 1.42);
  f.block([x + 26 * d, 162, 0], [24, 17, 37], steel, 2.16);
  f.block([x + 37 * d, 162, 0], [6, 13, 34], yellow);
  for (const k of sides) {
    f.beam([x - 8 * d, 182, 18 * k], [x + 15 * d, 225, 8 * k], 7.88, 6.48, petrol);
    f.beam([x + 11 * d, 180, 11 * k], [x + 16 * d, 227, 11 * k], 6.81, 7.41, ivory);
    f.beam([x + 13 * d, 218, 10 * k], [6 * d, 177, 10 * k], 1.37, 1.64, steel);
    f.beam([x + 13 * d, 208, 10 * k], [43 * d, 177, 10 * k], 1.34, 1.47, iron);
  }
  f.block([x + 15 * d, 222, 0], [13.14, 17.06, 31], vermilion, 2.84);
  f.drum([x + 15 * d, 222, 0], 6, 35, iron, 6, 16, axial);
  for (const k of sides) f.drum([x + 15 * d, 222, k * 18], 3.89, 2.81, amber, 3.89, 12, axial);
  f.drum([x + 16 * d, 236, 0], 2.34, 16, steel, 1.32, 9);
  f.drum([x + 16 * d, 245, 0], 1.55, 3.73, frost, 1.55, 9);
}

function span(f: Frame) {
  f.block([0, 165, 0], [171, 9.52, 38.51], iron);
  f.block([0, 175, 0], [160, 6.74, 34.13], steel);
  for (const d of sides) {
    f.block([0, 163, 18 * d], [143, 7.63, 7.87], petrol);
    f.block([0, 165, 22 * d], [141, 2.11, 2.3], yellow);
    f.block([0, 177, 17 * d], [153, 4.11, 6.73], ivory);
    f.block([0, 159, 9 * d], [157, 4.31, 3.21], coal);
    for (let i = 0; i < 10; i++) {
      const u = -60 + i * 12;
      f.beam([u, 164, 19 * d], [u + 6, 177, 19 * d], 3.17, 3.11, ceramic);
      f.beam([u + 12, 164, 19 * d], [u + 6, 177, 19 * d], 2.62, 2.55, ivory);
      f.block([u + 6, 160, 22 * d], [8.77, 1.06, 1.93], frost);
    }
  }
  f.block([0, 169, 0], [21, 19, 49], orange, 2.41);
  for (const d of sides) {
    f.drum([0, 169, 24 * d], 8.18, 3.54, iron, 8.18, 16, axial);
    f.drum([0, 169, 26 * d], 5.61, 1.62, amber, 5.61, 16, axial);
  }
}
function apron(f: Frame) {
  f.block([0, -7, 0], [277, 15.61, 122], concrete);
  f.block([0, 0.47, 0], [148, 2.37, 102.21], iron);
  f.block([0, 1.54, 0], [106, 2.1, 90.47], steel);
  f.block([0, 2.61, 0], [88, 0.71, 66.97], petrol);
  for (const d of sides) {
    f.block([d * 45, 2.92, 0], [2.41, 0.95, 72.18], ivory);
    f.block([d * 134, -3, 0], [61, 16.19, 142], concrete, 2.33);
    f.block([d * 145, 5, 0], [35, 4.28, 86], coal);
    for (let i = 0; i < 4; i++) {
      stack(f, 145 * d, 7.13, -26 + i * 17, 1 + (i % 2), i + Number(d > 0));
      f.block([d * 46, 3.43, -26 + i * 17], [3, 0.65, 7], amber);
    }
    for (const k of sides) {
      f.block([d * 44, 1, 48 * k], [11, 8.24, 8.3], orange, 1.36);
      f.block([d * 44, 5, 48 * k], [9, 2.41, 6.26], frost);
      f.beam([d * 44, 6, k * 48], [d * 56, 19, k * 47], 3.77, 5.73, steel);
    }
  }
}
function shuttle() {
  const f = new Frame();
  f.block([0, 1, 0], [38, 5.12, 28], coal, 1.93);
  f.block([0, -5, 0], [32, 9.51, 23.81], cobalt, 2.46);
  for (const d of sides) {
    f.block([14 * d, -4, 0], [7.93, 13.27, 27], yellow, 2.03);
    f.block([14 * d, -11, 0], [7.16, 2.13, 24], iron);
    f.block([0, -4, 12 * d], [21, 4.66, 2.1], windowpane);
    f.block([0, -9, 11.73 * d], [11.37, 2.3, 1.66], amber);
    f.block([14 * d, -4, 13.57 * d], [3.64, 4.78, 1.76], frost);
  }
  return f.finish();
}
export function windgate(yard: Landing) {
  const f = new Frame();
  for (const k of sides) tower(f, k);
  span(f);
  apron(f);
  const base: Vec3 = [gate[0], gateDeck, gate[2]];
  const spin = generators(yard, f, base);
  yard.add(f.finish(), [transform(base)], 2006, 10100);
  const carriage = yard.add(shuttle(), [transform([gate[0], gateDeck + 158, gate[2]])], 2007, 5700);
  return (time: number, active: number) => {
    spin(time, active);
    const x = Math.fround(gate[0] + 39 * Math.sin(time * 0.23 + active * 0.75));
    const m = carriage.instances[0].model;
    if (m[12] === x) return;
    m[12] = x;
    carriage.revision++;
  };
}
