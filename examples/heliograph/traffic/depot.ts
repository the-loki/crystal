import { atGround, deck } from "./dock.ts";
import {
  amber,
  ceramic,
  coal,
  cobalt,
  concrete,
  Frame,
  frost,
  glass,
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

const paint = [cobalt, ivory, orange, petrol, vermilion, ceramic, yellow];
const ribbed = [0.96, 0.93, 0.86, 0.3] as const;

// The rail gauge and corner fittings are shared across the depots.
export function stack(f: Frame, x: number, y: number, z: number, height = 1, serial = 0) {
  for (let i = 0; i < height; i++) {
    const h = y + 6.82 + 13.73 * i;
    const [r, g, b] = paint[(serial + 3 * i) % paint.length];
    f.block([x, h, z], [25.1, 12.77, 14.41], [r, g, b, 0.3]);
    for (const k of sides) {
      f.block([x, h + 6.15 * k, z], [25.71, 1.22, 14.86], iron);
      f.block([x - 7.84, h + 3.17, z + 7.27 * k], [6.04, 2.25, 0.49], ivory);
      for (const d of sides) f.block([x + 12.3 * k, h, z + 7 * d], [1.14, 13.66, 1.07], steel);
    }
  }
}

export function dispatch(f: Frame, x: number, y: number, z: number) {
  f.block([x, y + 10, z], [65.51, 21.39, 47.6], concrete, 2.44);
  f.block([x, y + 15, z], [68, 8, 49], petrol, 1.41);
  f.block([x, y + 16, z], [68.71, 5.11, 49.71], windowpane);
  f.block([x, y + 20, z], [69, 2.27, 50], ivory);
  for (const d of sides) {
    f.block([x + 28 * d, y + 11, z], [6.24, 24, 51.68], steel);
    f.block([x + 28 * d, y + 17, z], [7.44, 9.5, 52.18], orange);
    for (let i = -3; i <= 3; i++) {
      f.block([x + 6.23 * i, y + 16, z + d * 25], [0.83, 7.71, 1.18], iron);
    }
    f.block([x + 7 * d, y + 22, z + 15 * d], [18.53, 4.13, 9.21], petrol, 1.21);
  }
  f.hull(
    [
      [y + 21, x - 8, z, 15, 11],
      [y + 43, x - 11, z, 10, 9],
      [y + 46, x - 11, z, 16, 12],
    ],
    ceramic,
  );
  f.block([x - 11, y + 42, z], [26, 6.27, 22], orange, 1.71);
  f.block([x - 11, y + 46, z], [43, 4.19, 30], coal, 1.76);
  f.hull(
    [
      [y + 47, x - 11, z, 18, 11],
      [y + 53, x - 11, z, 22, 15],
      [y + 59, x - 11, z, 21, 14],
    ],
    glass,
  );
  f.block([x - 11, y + 56, z], [43, 4.14, 31], windowpane);
  f.block([x - 11, y + 59, z], [46, 3.07, 33], ivory, 1.1);
  for (const d of sides) {
    f.block([x - 11 + 14 * d, y + 53, z], [2.58, 13.38, 32], steel);
    f.drum([x - 11 + 14 * d, y + 62, z], 1.41, 5.18, amber, 1.16, 8);
  }
  f.drum([x - 11, y + 64, z], 7.31, 9.32, petrol, 4.19, 14);
  f.drum([x - 11, y + 72, z], 1.76, 9.92, steel, 0.764, 10);
  f.drum([x - 11, y + 78, z], 0.918, 3.61, frost, 0.814, 8);
}

export function tank(f: Frame, x: number, y: number, z: number) {
  f.drum([x, y + 2, z], 15, 5.12, iron, 14, 24);
  f.drum([x, y + 17.13, z], 13.41, 28.51, ivory, 13.41, 24);
  f.drum([x, y + 28, z], 13.58, 4.81, orange, 13.58, 24);
  f.drum([x, y + 32, z], 13.44, 3.54, steel, 7.94, 24);
  f.drum([x, y + 34, z], 5.44, 2.48, coal, 5.44, 16);
  f.drum([x, y + 35, z], 4.46, 1.89, cobalt, 3.87, 16);
  f.pipe(
    [
      [x, y + 36, z],
      [x, y + 38, z],
      [x + 14, y + 38, z],
      [x + 15, y + 36, z],
      [x + 15, y + 4, z],
      [x + 17, y + 2, z],
      [x + 20, y + 2, z],
    ],
    1.17,
    steel,
  );
}

function storage(f: Frame) {
  f.block([-111, 37, -53], [75, 27.19, 52.31], petrol, 2.18);
  f.block([-111, 51, -53], [78, 5.71, 58.1], iron, 1.57);
  f.block([-111, 54, -53], [73, 3.41, 55.7], ribbed);
  for (const d of sides) {
    f.block([-111, 48, -53 + d * 26.5], [68, 3.86, 1.37], windowpane);
    for (const x of [-132, -111, -90]) {
      f.block([x, 34, -53 + d * 26.5], [16, 20.35, 1.19], steel);
      f.block([x, 34, -53 + d * 27.24], [13.69, 18, 1.07], ribbed);
      f.block([x, 44, -53 + d * 27.68], [14.86, 1.37, 1.51], orange);
      f.block([x, 46, -53 + d * 27.57], [9.16, 0.81, 0.91], amber);
    }
  }
  for (let i = -2; i <= 2; i++) {
    f.block([-111 + 15 * i, 41, -53], [3.77, 35, 58.7], cobalt);
  }
}
function causeway(f: Frame) {
  f.beam([148, 21.8, 0], [296, -1.4, 0], 39.32, 5.46, concrete);
  f.beam([148, 24, 0], [296, 0.8, 0], 34.86, 1.26, iron);
  for (const k of sides) {
    f.beam([151, 25, 18 * k], [292, 2.9, 18 * k], 2.68, 2.91, ceramic);
    f.beam([149, 24.64, 14 * k], [293, 2.07, 14 * k], 1.07, 0.538, yellow);
  }
  for (let i = 0; i < 10; i++) {
    const x = 153 + 14 * i,
      y = 24.74 - 0.15676 * (x - 148);
    f.beam([x, y, 0], [x + 7, y - 1.097, 0], 0.91, 0.44, ivory);
    for (const k of sides)
      if (i % 2 === 0) {
        f.block([x, y + 0.39, 18 * k], [4, 3.8, 3.14], petrol);
        f.block([x, y + 2.63, 18 * k], [2.71, 1.29, 2.38], amber);
      }
    if (i % 2 === 0) continue;
    f.block([x, y * 0.5 - 2, 0], [8.11, y - 1, 34.41], concrete);
    f.block([x, y - 4, 0], [10.47, 3.1, 40], steel);
  }
  f.beam([14, 24.41, 0], [148, 24.41, 0], 2.36, 0.37, yellow);
  for (const k of sides) f.block([146, 30, 19 * k], [8, 12.3, 8.4], orange, 1.31);
}
export function marina(yard: Landing) {
  const f = new Frame();
  dispatch(f, -111, deck, 55);
  storage(f);
  causeway(f);
  for (let i = 0; i < 4; i++) {
    stack(f, 37, deck + 0.21, -70 + i * 17, 1 + (i % 3), i);
    stack(f, 67, deck + 0.21, -70 + i * 17, 2 - (i % 2), 3 + i);
  }
  for (const x of [33, 68]) tank(f, x, deck, 65);
  f.pipe(
    [
      [33, 38, 65],
      [33, 38, 39],
      [68, 38, 39],
      [68, 38, 65],
    ],
    2.3,
    yellow,
  );
  f.block([86, 35, 37], [8, 23, 18], iron);
  f.block([86, 45, 37], [9, 6.31, 21], orange);
  for (const d of sides)
    for (const x of [-104, 3, 89]) {
      f.drum([x, 40, d * 98], 1.47, 33, iron, 0.967, 8);
      f.block([x, 57, d * 98], [10.08, 3.77, 5.46], steel);
      f.block([x, 56, d * 98], [9.3, 3.23, 5.87], frost);
    }
  yard.add(f.finish(), [atGround()], 2006, 5900);
}
