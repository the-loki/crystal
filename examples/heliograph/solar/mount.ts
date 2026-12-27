import { transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  ceramic,
  coal,
  concrete,
  Frame,
  frost,
  iron,
  ivory,
  orange,
  origin,
  type Site,
  steel,
  tau,
  windowpane,
  yaw,
} from "./frame.ts";

export function forks(site: Site) {
  const f = new Frame();
  for (const s of [-1, 1]) {
    const arm = s * 212;
    f.hull(
      [
        [-4, 274 * s, 0, 101, 157],
        [19, 274 * s, 0, 101, 157],
        [43, 266 * s, 0, 86, 143],
      ],
      concrete,
    );
    f.hull(
      [
        [40, 266 * s, 0, 79, 135],
        [176, 223 * s, 0, 51, 74],
        [286, arm, 0, 26, 50],
        [365, arm, 0, 24, 47],
      ],
      iron,
    );
    for (const front of [-1, 1]) {
      f.hull(
        [
          [42, 271 * s, front * 85, 74, 44],
          [82, 253 * s, front * 79, 66, 43],
          [189, 227 * s, front * 56, 41, 29],
          [305, arm, front * 34, 20, 13],
          [356, arm, front * 28, 19, 11],
        ],
        ivory,
      );
      f.hull(
        [
          [92, 257 * s, front * 120, 58, 8],
          [116, 252 * s, front * 113, 54, 8],
        ],
        orange,
      );
    }
    f.drum([arm, 368, 0], 50, 44, iron, 50, 52, across);
    f.drum([s * 234, 368, 0], 45, 5, ceramic, 45, 52, across);
    f.drum([s * 238, 368, 0], 32, 6, orange, 30, 52, across);
    f.drum([s * 241, 368, 0], 22, 8, coal, 22, 48, across);
    f.drum([s * 186, 368, 0], 22, 34, steel, 22, 48, across);
  }
  bridge(f);
  for (const side of [-1, 1]) {
    pier(f, side);
    drive(f, side);
  }
  tower(f);
  site.add(f.finish(), [transform(origin, [0, yaw, 0])]);
}

function bridge(f: Frame) {
  f.block([0, 127, -32], [391, 13, 27], windowpane);
  for (const y of [108, 118, 134, 139]) {
    f.block([0, y, -32], [394, y === 118 ? 6 : 3, 36], y === 134 ? ceramic : iron);
  }
  for (const front of [-1, 1]) {
    const z = -32 + front * 16;
    for (let i = 0; i < 18; i++) {
      const x = (i - 9) * 21;
      f.block([x, 124, z], [2.6, 30, 2.6], iron);
      const base = i % 2 ? 108 : 139;
      f.beam(
        [x, base, z],
        [x + 21, 247 - base, z],
        i % 9 < 2 ? 2.2 : 1.8,
        2.9,
        i % 9 < 2 ? orange : ceramic,
      );
      f.block([x + 6, 137, z], [5.1, 1.3, 1.9], i % 3 ? amber : frost);
    }
    for (let i = 0; i < 2; i++)
      f.pipe(
        [
          [-196, 104 + i * 7, z - 3 * front],
          [196, 104 + i * 7, z - 3 * front],
        ],
        2.4,
        i ? steel : orange,
      );
  }
  f.block([0, 140, -32], [81, 12, 55], ceramic, 1.36);
  f.block([0, 135, -3], [63, 8, 5], windowpane);
  for (const s of [-1, 1]) f.block([s * 33, 135, -1], [4.8, 17, 4.5], orange);
}
function pier(f: Frame, s: number) {
  // Inclined cable trays follow the piers. The outer service lift runs straight to the drive.
  for (const front of [-1, 1]) {
    for (const sign of [-1, 1]) {
      const path: Vec3[] = [
        [(271 + sign * 43) * s, 47, front * 129],
        [(253 + sign * 38) * s, 82, front * 124],
        [(227 + sign * 21) * s, 189, front * 87],
        [(212 + sign * 12) * s, 305, front * 49],
        [(212 + sign * 11) * s, 350, front * 41],
      ];
      for (let i = 1; i < path.length; i++) f.beam(path[i - 1], path[i], 6.84, 6.7, steel);
    }
    f.hull(
      [
        [51, s * 271, front * 131, 55, 7],
        [85, s * 252, front * 124, 49, 8],
      ],
      iron,
    );
    f.hull(
      [
        [60, s * 266, front * 138, 53, 6],
        [78, s * 256, front * 132, 49, 6],
      ],
      windowpane,
    );
    for (let i = -3; i <= 3; i++)
      f.beam(
        [(266 + 14 * i) * s, 53, 145 * front],
        [(252 + 13 * i) * s, 84, 138 * front],
        2.1,
        3.6,
        ceramic,
      );
    for (const edge of [-1, 1]) {
      f.beam(
        [(265 + edge * 61) * s, 53, 146 * front],
        [(249 + edge * 54) * s, 84, 138 * front],
        6.6,
        4.9,
        steel,
      );
      for (let i = 0; i < 5; i++) {
        const x = s * (249 + edge * (30 + 5 * i));
        f.beam([x, 98, 128.5 * front], [x - 4 * s, 112, 124.9 * front], 1.91, 1.53, ivory);
      }
    }
    for (const y of [54, 82]) {
      f.block(
        [s * (y === 82 ? 254 : 266), y, front * (y === 82 ? 136 : 145)],
        [119, 3.8, 11],
        iron,
      );
    }
    f.hull(
      [
        [166, 233 * s, front * 97, 33, 7],
        [191, 227 * s, front * 90, 31, 7],
      ],
      steel,
    );
    for (let i = 0; i < 6; i++)
      f.block(
        [s * (232 - 1.22 * i), 170 + i * 3.5, front * (105 - i * 1.01)],
        [51, 1.51, 3.34],
        coal,
      );
    f.hull(
      [
        [222, 222 * s, front * 78, 9, 6],
        [306, 212 * s, front * 48, 7, 5],
      ],
      iron,
    );
    f.beam([s * 223, 226, front * 83], [s * 212, 302, front * 55], 3.8, 1.94, orange);
  }
  f.hull(
    [
      [39, s * 315, 0, 33, 63],
      [205, s * 295, 0, 19, 35],
      [324, s * 271, 0, 13, 18],
    ],
    ceramic,
  );
  f.hull(
    [
      [43, s * 343, 0, 13, 18],
      [228, s * 301, 0, 8, 14],
      [314, s * 284, 0, 7, 13],
    ],
    iron,
  );
  for (const z of [-27, 27]) {
    for (let i = 0; i < 3; i++) {
      const x = s * (325 + i * 8);
      f.pipe(
        [
          [x, 35, z],
          [x, 97, z],
          [s * (288 + i * 6), 233, z],
          [s * (264 + i * 5), 338, z],
          [s * 240, 362, z],
        ],
        i ? 2.18 : 3.47,
        i === 1 ? orange : steel,
        8,
      );
    }
  }
  for (let i = 0; i < 8; i++) {
    const y = 95 + 31 * i,
      x = 319 - 6 * i;
    const d = 56 - i * 2.13,
      offset = x + 24;
    f.block([s * x, y, 0], [65, 2.9, 2 * d], i % 4 === 3 ? orange : iron);
    f.block([s * x, y + 1.7, 0], [68, 0.69, 2 * d + 1.2], steel);
    for (const front of [-1, 1]) {
      f.beam([s * (x + 28), y + 4, 0], [s * (x + 28), y + 4, front * (d - 1)], 0.54, 0.53, orange);
      for (let j = 0; j < 4; j++) {
        const z = front * (d - 1) * (j + 1) * 0.25;
        f.block([s * (x + 28), y + 3, z], [0.63, 2.8, 0.63], steel);
      }
      if (i < 7) {
        f.beam(
          [s * offset, y, front * (d - 7)],
          [s * (offset - 6), y + 31, front * (d - 9)],
          2.6,
          2.3,
          steel,
        );
        f.beam(
          [s * offset, y, front * (d - 7)],
          [s * (offset - 43), y + 31, front * (d - 9)],
          2.1,
          1.6,
          ceramic,
        );
      }
    }
    for (const z of [-1, 1])
      f.beam([s * (x - 5), y, z * (42 - i * 1.77)], [s * (x - 65), y - 27, z * 45], 4.5, 5, steel);
  }
}
function drive(f: Frame, s: number) {
  const x = 247 * s;
  f.drum([x, 368, 0], 15, 12, steel, 15, 24, across);
  f.drum([s * 254, 368, 0], 11, 3, iron, 11, 24, across);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24,
      y = 368 + 38 * Math.cos(a),
      z = 38 * Math.sin(a);
    f.drum([s * 237, y, z], 1.84, 4, iron, 1.84, 6, across);
    f.block(
      [s * 213, 368 + 49 * Math.cos(a), 49 * Math.sin(a)],
      [34, 5, 4.3],
      i % 6 === 0 ? orange : steel,
      0,
      [a, 0, 0],
    );
  }
  f.block([s * 271, 344, 0], [36, 30, 47], iron, 2);
  f.block([s * 276, 342, 0], [34, 12, 51], windowpane);
  f.block([s * 274, 355, 1], [41, 7, 53], ceramic);
  for (const z of [-34, 34])
    f.pipe(
      [
        [s * 222, 364, z],
        [s * 252, 364, z],
        [s * 269, 355, z],
        [s * 269, 342, z * 0.65],
      ],
      2.3,
      orange,
    );
}
function tower(f: Frame) {
  const x = -281;
  f.block([x, 359, 0], [29, 10, 41], orange);
  for (let j = 0; j < 8; j++) {
    const at = (sign: number, y: number, z: number): Vec3 => [
      x + sign * (14 - 0.067 * (y - 354)),
      y,
      z * 10,
    ];
    const y = 358 + j * 11;
    for (const sign of [-1, 1]) {
      f.beam(at(sign, y, 1), at(-sign, y + 11, 1), 1.1, 1.4, steel);
      f.beam(at(sign, y, -1), at(-sign, y + 11, -1), 1.2, 1.3, steel);
      f.beam(at(sign, y, 1), at(sign, y + 11, -1), 1.4, 1.5, iron);
      for (const z of [-1, 1])
        f.beam(at(sign, y, z), at(sign, y + 11, z), 2.21, 2.16, j % 4 < 2 ? orange : ivory);
    }
  }
  f.block([x, 447, 0], [24, 4, 29], iron);
  f.block([x, 454, 0], [19, 12, 19], ceramic);
  f.block([x, 455, 0], [21, 4, 22], windowpane);
  for (const side of [-1, 0, 1]) {
    const h = side === 0 ? 59 : side > 0 ? 25 : 15;
    const p = (t: number): Vec3 => [x + side * 8, 457 + t, 0];
    f.drum(p(h * 0.5), 1.8, h, steel, 0.57, 8);
    f.drum(p(h), 1.5, 2.1, amber, 1, 8);
    if (!side) {
      f.drum(p(16), 5, 8, orange, 4.4, 12);
      for (const y of [19, 27, 35]) f.drum(p(y), 5, 1.2, steel, 5, 12);
    }
  }
}
