import type { Collider } from "../flight/terrain.ts";
import { galleries } from "./gallery.ts";
import { outflow } from "./outflow.ts";
import {
  across,
  ash,
  axial,
  bone,
  cement,
  chalk,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

export function quayHulls(hulls: Collider[]) {
  for (const d of sides) {
    hulls.push({ center: world(61, 13, 73 + d * 57.5), size: [417, 42, 18], yaw });
    hulls.push({ center: world(61, 31, 73 + d * 56), size: [419, 5, 22], yaw });
  }
}

function piling(f: Frame, d: number) {
  const z = (v: number) => 73 + d * v;
  f.block([61, 10, z(57.5)], [417, 39, 17.6], cement);
  f.block([61, 31, z(56)], [419, 5, 22], bone);
  f.block([61, 33.45, z(56.3)], [417, 1.17, 22.1], slate);
  f.block([61, 31.56, z(45.02)], [420, 0.69, 0.77], ore);
  f.block([61, 9, z(48.76)], [414, 13, 1.06], slate);
  for (let i = 0; i <= 32; i++) {
    const x = i * 12.79 - 143;
    const h = 20 + Math.sin(i * 8.16) * 3.81;
    f.block([x, h * 0.5 - 1.83, z(48.13)], [3.1, h + 7.38, 2.17], i % 4 ? slate : ore);
    f.block([x, h + 0.69, z(47.46)], [3.52, 1.61, 1.35], i % 3 ? ash : rust);
    if (i % 3 !== 1) continue;
    f.beam([x, 17, z(48.76)], [x, 29.71, z(44.93)], 3.24, 2.93, iron);
    f.block([x, 30, z(45)], [4.06, 4.21, 1.75], ash);
  }
  for (const x of [-127, 39, 247]) {
    f.block([x, 12, z(52)], [30, 39, 12], sea);
    for (const s of sides) {
      f.block([x + s * 11, 15, z(46.18)], [4.12, 34, 3.16], ore);
      f.drum([x + s * 10.8, 19, z(44.61)], 1.26, 26.81, iron, 1.51, 8);
      f.drum([x + s * 10.8, 23, z(44.61)], 1.74, 1.46, ochre, 1.82, 8);
    }
    f.block([x, 18, z(45.84)], [6, 24, 1.16], iron);
    for (let j = 0; j < 8; j++) {
      const major = j % 3 === 0;
      f.block(
        [x + (major ? 0 : 1.21), 8.18 + j * 2.85, z(45.21)],
        [major ? 5.42 : 2.99, major ? 1.6 : 0.64, 0.43],
        major ? ochre : chalk,
      );
    }
  }
}

const outlets = [
  [-68, 1, 19.5],
  [156, 1, 21],
  [111, -1, 18.75],
  [-18, -1, 21.1],
] as const;

function outlet(f: Frame, x: number, d: number, y: number) {
  const z = (v: number) => 73 + d * v;
  f.block([x, y, z(47.78)], [24, 21.49, 4.37], ash);
  f.block([x, y, z(46.27)], [20.6, 18.79, 2.92], ore);
  f.drum([x, y, z(45.11)], 8.2, 5.35, jade, 8.2, 17, axial);
  f.drum([x, y, z(42.66)], 8.62, 1.72, rust, 8.62, 17, axial);
  f.drum([x, y, z(41.92)], 6.91, 1.38, iron, 6.91, 17, axial);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6;
    f.drum(
      [x + 7.75 * Math.sin(a), y + 7.75 * Math.cos(a), z(41.83)],
      0.418,
      0.731,
      bone,
      0.441,
      6,
      axial,
    );
  }
  for (const s of sides) {
    f.block([x + s * 11.64, y, z(45.4)], [1.54, 23, 2.65], slate);
    f.block([x + s * 11.6, y + 7.7, z(44.07)], [1.61, 3.6, 0.76], ochre);
  }
  if (x === -18)
    for (let j = -3; j <= 3; j++)
      f.block([x + j * 1.81, y, z(41.14)], [0.747, 2 * Math.sqrt(49 - (j * 1.81) ** 2), 0.78], ash);
}

function header(f: Frame) {
  // Two parallel return pipes only on the works side, split at the gate shoes.
  for (const [x, w] of [
    [141, 167],
    [-44, 130],
  ]) {
    for (const [y, z] of [
      [38.14, 51.1],
      [36.46, 47.2],
    ]) {
      const v = 73 + z;
      f.drum([x, y, v], 1.807, w, y < 37 ? rust : jade, 1.807, 10, across);
      for (let k = -3; k <= 3; k++)
        f.drum([x + k * w * 0.151, y, v], 2.163, 0.98, ash, 2.163, 9, across);
    }
    for (const d of sides) {
      const u = x + d * (w * 0.5 - 0.69);
      f.pipe(
        [
          [u - d * 1.7, 36.46, 120.2],
          [u, 36.46, 120.2],
          [u + d * 3, 36.46, 122],
          [u + d * 3, 36.46, 129],
        ],
        1.78,
        rust,
        9,
      );
    }
  }
}
export function quays(yard: Yard) {
  const f = new Frame();
  for (const d of sides) piling(f, d);
  for (const [x, d, y] of outlets) outlet(f, x, d, y);
  header(f);
  galleries(f);
  yard.add(f.finish(), undefined, 2118);
  outflow(yard, outlets);
}
