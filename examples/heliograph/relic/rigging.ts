import type { Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { keel, onboard, wrecks } from "./carrier.ts";
import { ice, pearl, warm } from "./lamps.ts";
import {
  amber,
  ash,
  axial,
  bone,
  chalk,
  Frame,
  iron,
  jade,
  melt,
  ochre,
  ore,
  rust,
  sea,
  sides,
  slate,
  type Yard,
} from "./yard.ts";

function wheelhouse(f: Frame) {
  for (const d of sides) {
    f.block([-61, 10, d * 24.6], [41, 12.7, 1.49], sea);
    f.block([-61, 18, d * 24.6], [48, 4.1, 1.72], ore);
    f.block([-62, 24, d * 26.4], [54, 2.3, 2.71], ochre);
    f.block([-51, 40, d * 26], [25.64, 5.72, 11.46], bone);
    f.block([-51, 48, d * 31.6], [28.5, 1.74, 1.71], ore);
    f.block([-51, 49, d * 32], [29, 1.46, 1.71], ochre);
    f.block([-51, 45, d * 31.8], [27, 5.36, 1.48], iron);
    f.beam([-65, 23, d * 18], [-55, 39, d * 29], 4.16, 3.74, ash);
    f.block([-56, 33, d * 20.72], [29, 4.31, 1.1], sea);
    f.block([-57, 28, d * 22.3], [30, 1.75, 4.2], ash);
    for (let j = 0; j < 6; j++) {
      f.block([-78 + j * 7, 11, d * 25.27], [4.77, 4.57, 1.34], iron);
      f.block([-78 + j * 7, 13.27, d * 25.73], [5.11, 0.82, 1.42], bone);
      f.block([-65 + j * 5.36, 45, d * 32.16], [0.81, 6, 1.38], chalk);
    }
    f.block([-79, 18, d * 27], [11, 5, 6], jade);
    f.block([-68, 26, d * 25.5], [9, 2.77, 6], iron);
    f.block([-74, 22, d * 28.8], [9.2, 2.47, 9.4], ash);
    f.block([-53, 8.71, d * 28.6], [10.5, 1.83, 9.5], rust);
    f.block([-51, 4, d * 29.8], [2.4, 9, 4.6], iron);
    f.block([-71, 8, d * 29], [14, 5, 5.6], ore);
    f.block([-71, 10.5, d * 29], [16.2, 2.33, 6.12], ochre);
    f.block([-71, 12, d * 29], [11.73, 1.5, 5.3], bone);
    f.beam([-80, 1, d * 28], [-73, 12, d * 28], 2, 2, ash);
    f.beam([-75, 23.4, d * 30.7], [-55, 9, d * 30.7], 4.11, 1.52, bone);
    f.beam([-75, 25.4, d * 32], [-55, 11, d * 32], 0.57, 0.41, ochre);
    for (let i = 0; i < 5; i++)
      f.block([-75 + i * 4.6, 24.42 - i * 3.31, d * 32], [0.49, 2.82, 0.45], iron);
    f.drum([-88, 17, d * 15], 4.23, 35, rust, 4.18, 10);
    f.drum([-88, 4, d * 15], 5.12, 7.83, iron, 5.23, 10);
    f.drum([-88, d === 1 ? 35 : 43, d * 15], 4.38, d === 1 ? 21 : 24, sea, 5.19, 10);
    f.drum([-88, d === 1 ? 43 : 53, d * 15], 5.62, 5.21, iron, 4.78, 10);
  }
  for (const x of [-65, -37]) {
    f.block([x, 44.7, 0], [1.82, 5.93, 62.86], iron);
    f.block([x, 48, 0], [2.31, 1.3, 64.2], rust);
    for (let i = 0; i < 14; i++) f.block([x, 45, -29 + i * 4.49], [2.34, 5.53, 0.86], bone);
  }
  f.block([-39.7, 33, 0], [1.74, 5.61, 36.2], sea);
  f.block([-36.3, 22, 0], [2.3, 14.17, 25], ash);
  f.block([-36.28, 8, 0], [2.6, 10, 27.4], ore);
  f.block([-85.82, 17, 0], [3.23, 2.94, 46], jade);
  f.block([-85.38, 9, 0], [2.46, 11, 39.4], sea);
  f.block([-98, 6, 0], [16.4, 13.27, 26.1], jade);
  f.block([-98, 13, 0], [17.33, 1.82, 27.4], slate);
  f.block([-56, 52, 0], [12.44, 4.21, 37], jade);
}
function aerial(f: Frame) {
  f.drum([-57, 72, 0], 2.32, 42, bone, 1.24, 9);
  f.drum([-57, 94, 0], 1.28, 6, ore, 0.87, 8);
  f.drum([-57, 97, 0], 1.02, 2, amber, 0.86, 8);
  for (const s of sides) {
    f.beam([-58, 52, s * 13], [-57, 72, 0], 2.21, 1.71, ore);
    f.beam([-54, 54, s * 21], [-57, 85, 0], 0.4, 0.44, iron);
    f.block([-55, 70, s * 13], [2.74, 1.4, 7.4], ash);
    f.drum([-55, 72, s * 14], 1.83, 3.61, bone, 1.19, 11);
    f.beam([-55, 70, s * 13], [-57, 64, 0], 0.85, 0.91, rust);
  }
  f.block([-56, 70, 0], [2.84, 3, 29], sea);
  f.block([-57, 82, 0], [4.7, 3.77, 5.37], ochre);
  f.block([-57, 85, 0], [2.13, 2.72, 19.2], bone, 0, [0, 0.58, 0]);
  f.block([-54, 59, 0], [11.87, 2.41, 17.3], ore);
}
function bows(f: Frame) {
  for (const s of sides) {
    f.drum([108, -2, s * 19.3], 5.17, 6, ore, 4.36, 14, axial);
    f.drum([108, -2, s * 22], 3.31, 2.76, iron, 3.22, 12, axial);
    f.pipe(
      [
        [108, -2, s * 22],
        [107, -4, s * 24],
        [109, -21, s * 27],
        [124, -35, s * 34],
      ],
      0.93,
      iron,
      6,
    );
    for (let i = 0; i < 9; i++) {
      f.block(
        [107 + i * 0.22, -5 - i * 1.64, s * (24 + i * 0.29)],
        [1.9, 1.8, 1.47],
        i % 2 ? ash : rust,
        0,
        [i * 0.73, 0.61, i * 0.19],
      );
    }
    f.beam([108, -19, s * 27], [103, -15, s * 27], 2.26, 2.38, ash);
    f.beam([108, -19, s * 27], [114, -15, s * 27], 2.26, 2.38, ash);
    f.block([85, 17, s * 16.7], [14.27, 6.18, 1.77], sea);
    f.block([85, 21, s * 17], [14.68, 1.49, 2.84], ochre);
    f.drum([103, 17, s * 9.2], 3.23, 5, sea, 3.1, 9);
    f.drum([103, 20, s * 9.2], 4, 1.73, iron, 4, 9);
    f.pipe(
      [
        [103, 18, s * 9],
        [111, 17, s * 9],
        [115, 12, s * 10],
        [109, 4, s * 13],
      ],
      0.81,
      ash,
      6,
    );
    f.drum([130, 13, s * 5], 2.38, 4.7, ore, 2.12, 9);
    f.block([130, 15, s * 5], [6.41, 1.32, 4.1], ochre);
    f.beam([61, 5, s * 32], [99, 12, s * 21], 2.77, 2.11, bone);
  }
  f.drum([143, 27, 0], 1.24, 26, bone, 0.83, 9);
  f.drum([143, 40, 0], 1.41, 2.21, melt, 1.22, 9);
  f.block([143, 32, 0], [1.51, 1.82, 12.27], ore);
}

function derrick(f: Frame) {
  f.drum([81, 30, 0], 8.42, 21, ochre, 6.42, 16);
  f.drum([81, 40, 0], 8.48, 4, ash, 8.22, 16);
  f.block([81, 44, 0], [17, 7, 19], ore);
  f.block([83, 49, 0], [11, 6, 15], sea);
  f.block([83, 52, 0], [13, 1.82, 16], ochre);
  const point = (i: number, h: number, d: number): Vec3 => [
    81 - i * 8.4,
    43 + i * 1.5 + h,
    d - i * 1.2,
  ];
  for (const d of sides) {
    f.beam(point(0, 0, d * 3), point(10, 0, d * 3), 2.31, 2.18, ochre);
    f.beam(point(0, 6, d * 3), point(10, 6, d * 3), 2.21, 2.37, ore);
    for (let i = 0; i < 10; i++) {
      f.beam(point(i, i % 2 ? 0 : 6, d * 3), point(i + 1, i % 2 ? 6 : 0, d * 3), 1.12, 1.83, rust);
      if (d === 1) f.beam(point(i, 0, d * 3), point(i, 0, -d * 3), 0.97, 1.2, ash);
    }
    f.beam([87, 46, d * 4], [78, 65, d * 5], 1.83, 1.91, jade);
    f.beam([78, 65, d * 5], point(8, 6, d * 3), 0.61, 0.58, iron);
    f.drum([78, 65, d * 5], 3, 3.72, rust, 2.7, 9, axial);
    f.drum([-3, 60, -12 + d * 3], 3.65, 3.81, iron, 3.42, 10, axial);
    f.beam([-3, 58, -12 + d * 2], [-3, 11, -12 + d * 2], 0.67, 0.51, iron);
  }
  f.block([-3, 11, -12], [5.4, 5.21, 8.93], ochre);
  f.pipe(
    [
      [-3, 9, -12],
      [-3, 4, -12],
      [-2, 2, -12],
      [1, 2, -12],
      [2, 6, -12],
    ],
    0.89,
    ash,
    7,
  );
}

export function rigging(yard: Yard) {
  for (const p of wrecks) {
    const f = new Frame();
    if (p.bow) {
      derrick(f);
      bows(f);
    } else {
      wheelhouse(f);
      aerial(f);
    }
    yard.add(f.finish(), [keel(p)]);
  }
  yard.lamp([1036, 94, 196], pearl, 113);
  yard.lamp([1008, 125, 196], warm, 95);
  yard.lamp([1409, 88, 227], warm, 121);
  yard.lamp([1492, 72, 209], ice, 114);
}
export function riggingHulls(hulls: Collider[]) {
  const [stern, bow] = wrecks;
  const aft = onboard(stern, hulls),
    fore = onboard(bow, hulls);
  aft([-57, 74, 0], [6, 47, 7]);
  aft([-56, 70, 0], [4.2, 5.11, 34]);
  aft([-88, 40, -15], [10, 33, 10]);
  aft([-88, 34, 15], [10, 24, 10]);
  aft([-98, 7, 0], [17, 14, 27]);
  fore([81, 36, 0], [17, 34, 17]);
  fore([143, 28, 0], [3.27, 26, 3.11]);
  for (let i = 0; i < 6; i++) fore([75 - i * 14, 47 + i * 2.5, -i * 2], [14, 9.3, 9.2]);
  fore([-3, 33, -12], [4.5, 58, 6]);
}
