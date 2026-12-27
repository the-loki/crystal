import type { Color } from "@crystal/geometry";
import {
  across,
  amber,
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
  type Yard,
} from "./yard.ts";

const corrugated: Color = [0.21, 0.293, 0.277, 0.4];
const shutter: Color = [0.061, 0.113, 0.13, 0.4];

function harbor(f: Frame) {
  for (let i = 0; i < 4; i++) {
    const x = 697 + i * 20;
    f.block([x, 20, 134], [16.8, 37, 4.15], iron);
    for (let j = 0; j < 5; j++)
      f.block([x + j * 2.93 - 5.85, 17.5, 131.6], [0.94, 33, 1.76], j % 2 ? ore : ash);
    f.block([x, 34, 134], [17.2, 6.4, 10.98], jade);
    f.block([x, 33, 128.4], [11.3, 1.42, 1.67], amber);
    f.pipe(
      [
        [x, 50, 148],
        [x, 50, 139],
        [x, 47, 136],
        [x, 33, 136],
      ],
      2.8,
      rust,
      10,
    );
    f.drum([x, 43, 136], 3.46, 1.34, iron, 3.46, 10);
    if (i !== 3) f.block([x + 10, 20, 134], [4.2, 41, 12], bone);
    f.block([x, 49, 144], [14.72, 6.87, 1.76], shutter);
    f.drum([x, 55, 161], 6.68, 3.31, cement, 6.24, 12);
    f.drum([x, 57, 161], 5.41, 1.83, ochre, 4.52, 12);
    f.drum([x, 43, 207], 3.8, 61, ash, 3.8, 9, axial);
    f.drum([x, 43, 199], 4.73, 2.61, rust, 4.73, 9, axial);
    f.drum([x, 43, 218], 4.73, 2.61, jade, 4.73, 9, axial);
  }
  for (const s of sides) {
    const x = 727 + s * 42;
    f.block([x, 18, 184], [7.17, 49, 113], chalk);
    f.block([x, 40, 184], [7.56, 3.46, 116], ore);
    f.block([x, 39, 137], [8.26, 6.15, 15.7], ochre);
    f.block([x, 48, 169], [8.71, 12.1, 39], slate);
    f.beam([x, 52, 182], [x, 40, 208], 6.87, 4.75, sea);
    f.block([x, 45, 234], [9, 35, 15], bone);
    f.block([x, 58, 231], [10.12, 4, 21.54], jade);
  }
  f.block([727, 58, 228], [119, 9.2, 16], sea);
  f.block([727, 57, 221], [122, 2.2, 4], rust);
}
function mill(f: Frame) {
  for (let i = 0; i < 6; i++) {
    const z = 331 + i * 20.8;
    f.beam([704, 166, z], [704, 154, z + 20], 91, 3.91, corrugated);
    f.block([704, 160, z], [89, 12.21, 2.53], sea);
    for (const side of sides) {
      const x = 704 + 47 * side;
      f.beam([x, 166, z], [x, 154, z + 19], 3.2, 3.2, ore);
      f.block([x, 161, z], [3.13, 12.87, 3.1], ash);
      f.block([x, 117, z + 4], [2.1, 33.3, 12.62], shutter);
      f.block([x, 123, z - 5.41], [6.42, 39.31, 5.81], bone);
    }
  }
  for (const s of sides) {
    f.block([704, 122, 386 + s * 65], [86, 32, 3.78], corrugated);
    f.block([705, 113, 386 + s * 66], [77, 7.33, 4.67], iron);
    f.block([704, 148, 389 + s * 69], [97, 3.66, 2.91], ochre);
  }
  f.block([704, 145, 389], [104.1, 1.74, 142], slate);
  for (let i = 0; i < 6; i++) {
    const x = 689 + 17 * i;
    f.block([x, 69, 270], [13.3, 17, 3.04], shutter);
    f.block([x, 75, 268.4], [14.9, 2.16, 1.46], ash);
    f.block([x, 84, 268.8], [10.42, 1.31, 2.34], ochre);
  }
  f.block([729, 108, 300], [33.1, 11.06, 48], shutter);
  f.block([729, 114, 300], [37.23, 2.3, 51.11], rust);
  f.block([729, 120, 300], [34, 3.48, 49.4], slate);
  for (let i = 0; i < 3; i++) {
    const x = 766 + i * 14;
    f.pipe(
      [
        [x, 99, 296],
        [x, 118, 296],
        [x, 129, 308],
        [x, 129, 329],
        [x, 133, 348],
        [x, 116, 373],
      ],
      4.45,
      i === 2 ? rust : ash,
      10,
    );
    f.drum([x, 128, 320], 5.27, 2.6, ochre, 5.27, 9, axial);
    f.drum([x, 113, 296], 5.27, 2.2, sea, 5.27, 9);
  }
  f.block([768, 112, 362], [54, 37.1, 2.11], corrugated);
  f.block([767, 133, 415], [67.6, 4.1, 98.1], slate);
  f.block([802, 111, 414], [3.12, 27.42, 87], shutter);
}
function vent(f: Frame) {
  f.drum([760, 152, 605], 22.31, 61, bone, 21.1, 25);
  f.drum([760, 185, 605], 22.86, 11.4, sea, 18.36, 25);
  f.drum([760, 193, 605], 18.51, 6, ore, 9.73, 25);
  for (const y of [129, 149, 171])
    f.drum([760, y, 605], 22.94, 3.24, y === 171 ? ochre : rust, 22.94, 25);
  for (const d of sides) {
    const x = 760 + d * 13.7;
    f.pipe(
      [
        [x, 131, 550],
        [x, 173, 550],
        [x, 180, 542],
        [x, 180, 505],
      ],
      4.3,
      jade,
      8,
    );
    f.drum([x, 154, 550], 5.14, 3.1, ore, 5.14, 8);
    f.pipe(
      [
        [x, 171, 513],
        [x, 193, 525],
        [x, 197, 552],
        [x, 197, 575],
        [x, 187, 599],
      ],
      2.78,
      ash,
      8,
    );
  }
  f.block([759, 185, 492], [69.2, 15.12, 81.71], sea);
  f.block([759, 171, 493], [69.3, 3.16, 82.2], ore);
  for (let i = 0; i < 5; i++) f.block([794, 153, 466 + 12 * i], [4.7, 29, 9], shutter);
}
function headers(f: Frame) {
  for (let i = 0; i < 6; i++) {
    const z = 456 + i * 19;
    f.block([650, 195, z], [4.1, 117, 14.7], corrugated);
    f.block([648, 192, z + 7], [4.14, 132, 3.68], i === 4 ? rust : bone);
    f.block([642, 276, z], [4.7, 19.37, 12.42], shutter);
    f.block([702, 225, z], [4.6, 115, 9.7], ore);
  }
  const stages = [
    [677, 292, 504, 73, 4.8, 133, ore],
    [677, 280, 504, 70, 3, 130, jade],
    [677, 258, 504, 63, 7, 122, slate],
    [674, 311, 507, 58, 4, 93, ochre],
    [674, 314, 507, 60, 2, 92, slate],
  ] as const;
  for (const [x, y, z, w, h, d, c] of stages) f.block([x, y, z], [w, h, d], c);
  for (let i = 0; i < 3; i++) {
    const z = 541 + i * 13;
    f.pipe(
      [
        [691, 271, z],
        [698, 246, z],
        [726, 237, z],
        [726, 157, z],
        [710, 148, z],
        [685, 148, z],
      ],
      4.76,
      i === 1 ? jade : rust,
      9,
    );
    for (const y of [162, 210, 230]) f.drum([726, y, z], 5.76, 2.1, iron, 5.76, 9);
    f.drum([759, 206, 467 + i * 21], 7.84, 53, iron, 7.84, 10, across);
  }
  for (let i = 0; i < 4; i++) {
    const x = 659 + i * 12;
    f.block([x, 204, 452], [7.6, 106, 8], shutter);
    f.block([x, 251, 446], [8.8, 3.61, 8.75], ochre);
  }
  f.block([671, 265, 440], [57.84, 19, 5.1], sea);
  f.block([671, 272, 437], [54, 1.27, 1.34], amber);
}
export function hall(yard: Yard) {
  const f = new Frame();
  harbor(f);
  mill(f);
  vent(f);
  headers(f);
  yard.add(f.finish());
}
