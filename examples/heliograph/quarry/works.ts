import type { Vec3 } from "@crystal/geometry";
import type { Pad } from "./district.ts";
import {
  alloy,
  amber,
  ash,
  beacon,
  black,
  chalk,
  cold,
  concrete,
  Draft,
  enamel,
  glass,
  iron,
  ochre,
  red,
  ribbon,
  sides,
  solar,
  teal,
  warning,
  zinc,
} from "./draft.ts";
import { ladder, walkway } from "./equipment.ts";
import { sign } from "./sign.ts";

function bays(d: Draft, side: number) {
  for (const x of [-34, -11, 12, 35]) {
    d.block([x, 12.35, side * 49.73], [19.43, 22.31, 1.98], ash);
    d.block([x, 10.61, side * 51.27], [16.91, 18.37, 1.31], iron);
    d.block([x, 20.23, side * 51.97], [17.06, 2.26, 1.72], warning);
    d.block([x, 21.93, side * 53.15], [18.87, 1.33, 6.56], iron);
    d.block([x, 21.19, side * 55.61], [6.04, 0.81, 0.68], cold);
    for (let i = 0; i < 5; i++)
      d.block([x, 3.43 + i * 3.27, side * 51.97], [16.7, 0.39, 0.393], ash);
  }
}

export function hall() {
  const a = new Draft(),
    d = new Draft();
  a.block([0, 0.46, 0], [107, 2.26, 105], concrete);
  a.block([0, 19, 0], [96.61, 37, 99.12], alloy);
  a.block([0, 26.53, 0], [99.32, 4.19, 100.47], enamel);
  a.block([0, 38, 0], [98.54, 5.71, 101], ribbon);
  a.block([0, 42, 0], [104.51, 3.69, 104], ash);
  a.block([-11, 49.71, 0], [67.47, 13, 86], enamel);
  a.block([-11, 53.41, 0], [69.75, 4.18, 88], ribbon);
  for (const s of sides) {
    a.block([-11 + s * 17.79, 58.94, 0], [37.04, 2.41, 93.48], iron, [0, 0, -0.172 * s]);
    a.block([50.51 * s, 27.32, 0], [5.11, 12.81, 18.54], red);
    a.block([51.43 * s, 14.17, 0], [4.75, 19.53, 16.39], iron);
    for (let i = 0; i < 8; i++)
      a.block([s * 48.61, 17.41, -45.68 + i * 13.22], [1.26, 36.36, 1.64], zinc);
    bays(d, s);
    for (let i = 0; i < 5; i++) {
      d.block([-11 + s * 16.71, 60.46, -33.46 + i * 16.74], [27.86, 0.61, 15.56], solar, [
        0,
        0,
        -s * 0.172,
      ]);
    }
    d.block([51.46 * s, 14.47, 0], [4.87, 3.55, 14.83], glass);
    d.block([51.27 * s, 28.6, 0], [6.31, 2.87, 20.16], chalk);
  }
  for (let i = 0; i < 5; i++) {
    const z = -37.2 + i * 18.63;
    a.block([37.46, 44.7, z], [17.41, 3.21, 13.26], iron);
    d.drum([37.46, 46.84, z], 5.87, 1.91, ash, 12);
    d.drum([37.46, 47.86, z], 3.84, 0.56, zinc, 12);
    d.drum([37.46, 48.34, z], 2.32, 0.61, black, 10);
  }
  return { base: a.mesh(), detail: d.mesh(), size: [110, 64, 106] as Vec3 };
}
function refineryRoof(d: Draft) {
  for (const s of sides) {
    d.block([s * 24.36, 125, 0], [35.63, 9.81, 71.83], ash);
    d.block([s * 24.36, 130, 0], [31.26, 1.16, 66.41], iron);
    for (let i = 0; i < 3; i++) {
      const z = -21.31 + i * 21.17;
      d.drum([s * 24.36, 131.35, z], 9.57, 2.71, ash, 18);
      d.drum([s * 24.36, 132.87, z], 8.14, 1.23, black, 18);
      d.drum([s * 24.36, 133.81, z], 4.36, 1.46, iron, 14);
    }
    d.block([s * 47.38, 130.71, 35.92], [1.53, 28.6, 1.46], zinc);
    d.block([s * 47.38, 144.37, 35.92], [2.37, 3.17, 2.22], beacon);
  }
}
export function crusher() {
  const a = new Draft(),
    d = new Draft();
  a.block([0, 1.21, 0], [127.5, 4.2, 112.77], concrete);
  a.block([0.86, 22.73, 0], [114.63, 39.39, 93.54], enamel);
  a.block([0, 25.72, 0], [117.14, 9.54, 95.53], ribbon);
  a.block([0, 41.26, 0], [120, 5.51, 98.81], ash);
  a.block([0, 64.7, 0], [62.34, 44.15, 51.84], iron);
  a.block([0, 87.47, 0], [110.62, 12.46, 84.64], red);
  a.block([0, 102.51, 0], [88.16, 22.83, 73.18], alloy);
  a.block([0, 111.07, 0], [97.31, 7.32, 78.59], ribbon);
  a.block([0, 117.46, 0], [104.12, 5.64, 84.62], teal);
  for (const s of sides) {
    a.block([47.51 * s, 79, 0], [14.68, 84.41, 31.84], ash);
    a.block([49.47 * s, 79.2, 0], [13.68, 65.31, 23.51], ochre);
    a.block([0, 86.31, s * 42.91], [88.45, 21.62, 3.33], enamel);
    a.add(sign("ORE", 10.13, chalk), [1, 1, 1], [0, 86.19, s * 44.64], [0, s > 0 ? 0 : Math.PI, 0]);
    a.block([34.31 * s, 12.37, 0], [19.14, 19.64, 104.68], ash);
    for (const x of [-46, 46]) {
      a.block([x, 61.47, s * 33], [5.83, 47.52, 5.48], chalk);
      a.beam([x, 42.77, s * 33], [0, 81.44, s * 36], 3.88, red);
      d.block([x, 53.17, s * 37], [5.38, 3.73, 3.86], warning);
      d.block([x, 3.77, s * 52.64], [3.17, 3.62, 3.46], amber);
    }
    walkway(d, [-51, 43.95, s * 46.88], [51, 43.95, s * 46.88], 4.32);
    walkway(d, [-41, 96.71, s * 43.47], [41, 96.71, s * 43.47], 3.73);
    ladder(d, -45, s * 36.17, 44, 97.61);
    d.block([18.42 * s, 20.83, s * 49.46], [13.24, 2.29, 4.79], ochre);
    for (let i = 0; i < 8; i++)
      d.block([-39.92 + i * 11.46, 102.37, s * 36.74], [1.23, 12.82, 1.49], ash);
  }
  refineryRoof(a);
  return { base: a.mesh(), detail: d.mesh(), size: [130, 148, 116] as Vec3 };
}

function sawtooth() {
  const a = new Draft(),
    d = new Draft();
  a.block([0, 0.71, 0], [111.4, 2.52, 114.37], concrete);
  a.block([0, 21, 0], [100, 39.67, 101.24], enamel);
  a.block([0, 36.73, 0], [102.57, 8.16, 103.31], ribbon);
  a.block([0, 42.68, 0], [105.21, 4.46, 106.73], red);
  for (let i = 0; i < 5; i++) {
    const x = -42 + i * 21;
    a.block([x, 48.45, 0], [19.81, 9.74, 105.42], alloy);
    a.block([x + 7.11, 56.48, 0], [5.18, 8.42, 102.41], glass);
    a.block([x, 57.27, 0], [24.47, 1.92, 109.9], chalk, [0, 0, 0.423]);
    d.block([x + 0.32, 58.68, 0], [1.28, 0.68, 108.17], iron, [0, 0, 0.423]);
    for (const s of sides) d.block([x + 8.47, 56.48, s * 52.73], [2.32, 8.96, 0.91], iron);
  }
  for (const s of sides) {
    bays(d, s);
    a.block([51.7 * s, 17.31, 0], [7.39, 33.58, 26.14], alloy);
    a.block([51.7 * s, 34.72, 0], [9.26, 1.62, 29.77], ash);
    for (let i = 0; i < 7; i++)
      d.block([s * 50.95, 20.75, -46 + i * 15.31], [1.71, 39.54, 2.35], ash);
  }
  return { base: a.mesh(), detail: d.mesh(), size: [114, 64, 114] as Vec3 };
}

function office() {
  const a = new Draft(),
    d = new Draft();
  a.block([0, 1.41, 0], [107.31, 3.82, 106.89], concrete);
  a.block([0, 14.21, 0], [96, 23.68, 95], ash);
  a.block([0, 14.41, 0], [98.53, 7.89, 97.72], ribbon);
  a.block([-12.53, 38.41, -9.76], [71.9, 35.43, 61.62], alloy);
  for (let i = 0; i < 4; i++) {
    const y = 27.47 + i * 8.18;
    a.block([-12.44, y, -9.76], [73.14, 4.53, 62.97], ribbon);
    a.block([-12.42, y + 2.48, -9.56], [75.1, 1.27, 64.33], chalk);
  }
  a.block([7.41, 41.41, -10.94], [16.47, 37.98, 65.12], enamel);
  a.block([35.86, 27, 0], [18.39, 5, 86.58], iron);
  a.block([-23.68, 58.71, -3.12], [26.86, 6.17, 21.36], ash);
  a.block([-17.36, 26.61, 35.38], [61.82, 1.77, 22.94], concrete);
  a.block([32.73, 17.83, 44.06], [16.73, 28.41, 16.93], red);
  a.block([32.73, 11.2, 52.38], [11.82, 18.17, 1.73], glass);
  a.block([32.73, 20.13, 54.68], [19.83, 1.43, 9.2], iron);
  for (let i = 0; i < 13; i++) d.block([-44 + 4.72 * i, 14.27, 49.66], [1.29, 22.41, 3.74], zinc);
  for (let i = 0; i < 3; i++)
    d.block([34.47, 30.68, 26.52 - i * 24.73], [14.42, 0.84, 21.41], solar, [0, 0, -0.076]);
  d.drum([-25.73, 63.71, -7.17], 1.46, 5.36, iron, 10);
  d.drum([-25.73, 66.41, -7.17], 0.92, 1.48, beacon, 10);
  return { base: a.mesh(), detail: d.mesh(), size: [110, 64, 110] as Vec3 };
}

export function workshops([, , width, height, depth]: Pad) {
  if (height > 65 || depth > width * 1.5) return sawtooth;
  if (width > depth * 1.18) return hall;
  return office;
}
