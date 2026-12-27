import { lathe, tube, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { ice, pearl, warm } from "./lamps.ts";
import {
  amber,
  ash,
  axial,
  bone,
  cement,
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

const breaches = [
  { x: -868, v: -172, end: -125, h: 348 },
  { x: -900, v: 58, end: 19, h: 276 },
];
export function hangingHulls(hulls: Collider[]) {
  for (const { x, v, end, h } of breaches) {
    hulls.push({
      center: world(x, 443, (v + end) * 0.5),
      size: [34, 72, Math.abs(v - end) + 23],
      yaw,
    });
    hulls.push({ center: world(x, (h + 408) / 2, end), size: [34, 408 - h, 35], yaw });
  }
}

function split(f: Frame, { x, v, end, h }: (typeof breaches)[number]) {
  const s = Math.sign(end - v);
  const path: Vec3[] = [
    [x, 463, v],
    [x, 462, v + 14 * s],
    [x + 3, 454, v + 27 * s],
    [x + 1, 435, end],
    [x, 398, end],
    [x, h, end],
  ];
  f.add(tube(path, 14.7, 20, x < -884 ? rust : jade, false));
  const inside = tube(path, 11.51, 20, iron, false);
  for (let i = 0; i < inside.indices.length; i += 3) {
    const j = inside.indices[i];
    inside.indices[i] = inside.indices[i + 2];
    inside.indices[i + 2] = j;
  }
  for (let i = 0; i < inside.vertices.length; i += 12)
    for (let j = 3; j < 6; j++) inside.vertices[i + j] *= -1;
  f.add(inside);
  f.add(
    lathe(
      [
        [11, h],
        [16, h],
        [16, h + 7],
        [11, h + 7],
        [11, h],
      ],
      20,
      ore,
    ),
    [x, 0, end],
  );
  f.add(
    lathe(
      [
        [13, 397],
        [17, 397],
        [17, 404],
        [13, 404],
        [13, 397],
      ],
      20,
      ash,
    ),
    [x, 0, end],
  );
  for (const d of sides) {
    const a = -884 + d * 28;
    f.beam([a, 438, v - 4 * s], [a + 4, 382, end], 8, 6.23, ore);
    f.beam([a, 425, v], [a - 6, 416, v + s * 31], 11, 12, slate);
    f.beam([a + 4, 381, end], [a, 426, v + 11 * s], 4, 3.92, ash);
    for (let i = 0; i < 6; i++) {
      const u = a - d * i * 4;
      f.beam([u, 439, v - 1 * s], [u + 4, 424 - i * 4, v + s * (17 + i * 3)], 2.37, 2.1, iron);
      if (i % 2 === 0)
        f.block([u, 422 - i * 4, v + s * (16 + i * 3)], [6, 6, 12], cement, 0, [
          s * 1.12,
          0.83,
          i * 2.4,
        ]);
    }
    f.pipe(
      [
        [a, 418, v - 5 * s],
        [a + 7, 381, v + s * 13],
        [a + 13, 359, v + s * 18],
        [a + 11, 320, v + s * 6],
        [a + 21, 290, v],
      ],
      0.93,
      iron,
      6,
    );
  }
}

function canopy(f: Frame) {
  for (const [a, count] of [
    [-654, 17],
    [64, 6],
  ]) {
    for (const s of sides) {
      const x = -884 + s * 33;
      f.block([x, 415, a + count * 14], [6.42, 4.7, count * 28], ash);
      f.block([x, 445, a + count * 14], [2.87, 4.17, count * 28], jade);
      for (let i = 0; i < count; i++) {
        const v = a + i * 28;
        f.beam([x, i % 2 ? 431 : 416, v], [x, i % 2 ? 416 : 431, v + 28], 4.3, 4.31, ore);
        f.block([x + s * 4, 432, v], [3.4, 15, 5.13], rust);
        if (!(i % 2)) f.block([x + s * 6, 435, v], [2.77, 3.42, 4.1], amber);
      }
    }
  }
  for (const v of [-471, -349, -230, 127]) {
    f.block([-884, 398, v], [73, 14.4, 62], sea);
    f.block([-884, 382, v], [68, 7.91, 55], ochre);
    for (const d of sides) {
      const x = -884 + 24 * d;
      f.block([x, 305, v], [12, 169, 45], ash);
      f.block([x + d * 5, 324, v], [6, 114, 12], ore);
      for (const s of sides) f.beam([x, 365, v + 20 * s], [x, 422, v + 55 * s], 8.72, 11, cement);
    }
  }
}
function stump(f: Frame) {
  f.block([-884, 485, -235], [101, 14, 82], ore);
  f.block([-884, 495, -235], [108, 8, 86], slate);
  f.block([-884, 532, -248], [53, 32, 58], sea);
  f.block([-884, 567, -247], [59, 8, 52], ore);
  for (const d of sides) {
    const x = -884 + d * 37;
    f.beam([x, 496, -209], [x + d * 12, 601, -215], 7, 10, cement);
    f.beam([x, 496, -270], [x + d * 7, 549, -254], 8, 10, ash);
    f.beam([x, 556, -211], [x + d * 21, 584, -193], 4, 6, rust);
    f.beam([x, 521, -219], [x + d * 7, 546, -263], 4.5, 6, ore);
    f.beam([x + 3, 599, -216], [x + d * 8, 635, -232], 1.68, 1.66, iron);
    f.pipe(
      [
        [x + d * 8, 596, -215],
        [x + d * 14, 576, -205],
        [x + d * 21, 552, -195],
        [x + d * 18, 528, -153],
        [x + d * 31, 464, -161],
      ],
      1.04,
      ash,
    );
    f.block([x + d * 14, 453, -234], [7.9, 36, 20.3], jade);
    f.block([x + d * 18, 446, -234], [4.4, 13.71, 23.54], ochre);
    f.drum([x + d * 17, 462, -234], 8.11, 36, iron, 8.24, 9, axial);
    f.block([x + d * 13, 472, -218], [6.21, 14.6, 4.77], bone);
  }
  f.block([-882, 559, -246], [97, 8.13, 8], rust, 0, [0.16, -0.026, 0.172]);
}
function housing(f: Frame) {
  for (const s of sides) {
    const x = -884 + s * 46;
    f.block([x, 493, 289], [46, 23, 141], jade);
    f.block([x, 485, 289], [48, 5, 146], ochre);
    f.block([x, 462, 289], [41, 9, 151], iron);
    f.block([x, 745, 296], [11, 31, 93], bone);
    for (let i = 0; i < 9; i++) {
      const z = 231 + i * 15;
      f.block([x + s * 22, 496, z], [4.62, 12.73, 11], sea);
      f.block([x + s * 24, 480.18, z], [4.41, 5, 8.34], rust);
    }
    for (let j = 0; j < 3; j++) {
      const y = 559 + j * 68;
      f.block([x, y, 292], [12, 5, 109], ore);
      f.block([x + s * 4, y + 3, 292], [7, 2, 111], ochre);
      f.block([x + s * 7, y - 3, 244], [3, 1.47, 7], amber);
    }
    f.drum([x, 617, 268], 3.21, 234, sea, 3.1, 8);
    f.drum([x, 617, 263], 1.92, 234, ochre, 1.87, 7);
  }
  f.block([-884, 726, 290], [96, 17.74, 104], ash);
  f.block([-884, 738, 292], [99, 8.18, 109], jade);
  f.block([-884, 761, 312], [99, 5.12, 94], ochre);
  f.block([-884, 785, 299], [53, 18, 8], sea);
  f.block([-884, 787, 95], [38, 11.21, 18], iron);
  f.block([-884, 786, 86], [24, 2.82, 3.4], amber);
}
function valveRoom(f: Frame) {
  f.block([-884, 499, -606], [117, 17, 89], jade);
  f.block([-884, 509, -606], [119, 5.3, 94], ore);
  f.block([-884, 489, -607], [116, 4.1, 88], ochre);
  for (const d of sides) {
    const x = -884 + d * 16.4;
    f.drum([x, 463, -562], 18.41, 8.8, ash, 16.77, 18, axial);
    f.drum([x, 463, -558], 15.43, 3.91, ochre, 15.3, 18, axial);
    f.drum([x, 517, -606], 12.71, 15.21, sea, 13.71, 20);
    f.drum([x, 525, -606], 15, 4.2, iron, 13.7, 20);
    f.block([-884 + d * 45, 464, -564], [9.6, 49, 11], slate);
    f.block([-884 + d * 45, 473, -558], [6.3, 25, 4.72], ochre);
    f.block([-884 + d * 57, 493, -606], [6.1, 15, 57], sea);
  }
  for (let i = 0; i < 8; i++) f.block([-931 + i * 13, 500, -561], [9, 7.2, 3.21], iron);
}
export function collapse(yard: Yard) {
  const f = new Frame();
  canopy(f);
  for (const p of breaches) split(f, p);
  stump(f);
  housing(f);
  valveRoom(f);
  yard.lamp([-811, 455, -194], warm, 93);
  yard.lamp([-805, 554, 221], pearl, 177);
  yard.lamp([-788, 403, 116], ice, 115);
  yard.lamp([-811, 748, 264], warm, 177);
  yard.add(f.finish());
}
