import { transform, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { sign } from "../quarry/sign.ts";
import { arch, heading } from "../terrain/sandstone.ts";
import {
  carbon,
  cyan,
  glass,
  ivory,
  ochre,
  Parts,
  type Place,
  steel,
  tide,
  vermilion,
  white,
} from "./parts.ts";

const sides = [-1, 1];

function pier(p: Parts, s: number) {
  const x = 119 * s;
  // A deep steel spine takes load from both sets of raking struts.
  p.block([158 * s, 19, 91], [8.61, 9.17, 61], steel, "alloy");
  p.block([139 * s, 19, 61], [92, 8.63, 12], tide);
  for (const z of [70, 111]) {
    p.drum([158 * s, 10, z], 6.1, 39, carbon, "enamel", 5.26, 10);
    p.drum([158 * s, 3, z], 6.97, 13, steel, "alloy", 6.68, 10);
    p.drum([158 * s, 30, z], 5.78, 19, vermilion, "enamel", 4.89, 10);
  }
  p.drum([x, 17, 111], 11.1, 48, carbon, "enamel", 7, 12);
  p.drum([x, 1, 111], 14.2, 9, steel, "alloy", 12.8, 12);
  p.drum([x, 21.8, 111], 9.89, 22, ivory, "enamel", 8.35, 12);
  for (const y of [8, 16, 29, 36]) {
    p.drum([x, y, 111], 11.32 - 0.057 * y, 2.4, vermilion, "enamel", 11.12 - 0.056 * y, 12);
    p.drum([x, y - 1.17, 111], 11.52 - 0.057 * y, 0.52, steel, "alloy", 11.52 - 0.057 * y, 12);
  }
  for (let i = 0; i < 9; i++) {
    p.block([x, 10 + i * 2.63, 121.4 - i * 0.167], [i % 3 ? 3.6 : 6.8, 0.86, 2.78], carbon);
  }
  p.block([145 * s, 42, 89], [110, 9, 78], carbon, "enamel", [0, 0, 0], 1.4);
  p.block([145 * s, 46, 89], [111, 3.7, 79.1], ivory, "enamel", [0, 0, 0], 0.54);
  for (let i = 0; i < 7; i++) {
    const a = (97 + 13 * i) * s;
    p.block([a, 42, 127.93], [11.7, 5.1, 1.48], i % 3 ? steel : vermilion);
    p.block([a, 44.1, 128.78], [8, 0.51, 0.68], i % 2 ? ochre : cyan, "lamp");
    p.line(
      [
        [a, 18, 60],
        [a, 37.8, 121],
        [a, 42, 122],
      ],
      1.41,
      steel,
    );
  }
  for (const z of [62, 70, 78, 86, 94, 102, 110, 118]) {
    p.line(
      [
        [158 * s, 17, z],
        [94 * s, 39, z],
      ],
      1.19,
      tide,
    );
  }
  for (let i = 0; i <= 18; i++) {
    p.block([s * (91 + 5 * i), 49.9, 127.4], [0.31, 4.31, 0.41], ochre);
  }
  for (const y of [49.3, 51.97])
    p.line(
      [
        [91 * s, y, 127.4],
        [181 * s, y, 127.4],
      ],
      0.17,
      ochre,
    );
}

function watch(p: Parts, s: number) {
  const x = 124 * s;
  for (let i = 0; i < 7; i++) {
    const z = 81 + i * 6;
    p.block([x - 26.52 * s, 55.64, z], [1.8, 13.7, 5.09], i === 4 ? vermilion : steel);
    for (let j = 0; j < 7; j++)
      p.block([x - 27.61 * s, 52 + j * 1.12, z], [0.56, 0.51, 4.3], carbon);
  }
  for (const y of [50.67, 61.77, 75.29])
    p.line(
      [
        [x - 28 * s, y, 122],
        [x - 28 * s, y, 81],
      ],
      0.5,
      ochre,
    );
  for (let j = 0; j <= 7; j++) {
    const z = 77 + j * 7;
    p.block([91 * s, 49.9, z], [0.41, 4.31, 0.45], ochre);
    p.block([90 * s, 42, z], [1.66, 4.32, 5.9], j % 3 ? steel : vermilion);
    p.block([89.06 * s, 42.4, z], [0.34, 0.94, 4.91], cyan, "lamp");
  }
  for (const y of [49.3, 51.97])
    p.line(
      [
        [91 * s, y, 75],
        [91 * s, y, 127.7],
      ],
      0.15,
      ochre,
    );
  p.line(
    [
      [91 * s, 50.3, 74],
      [91 * s, 80.2, 74],
      [146 * s, 80.2, 74],
    ],
    0.67,
    steel,
  );
  p.block([x, 62, 100], [53, 30, 43], tide, "enamel", [0, 0, 0], 2);
  p.block([x, 69, 100], [56, 10.6, 46], glass, "visor", [0, 0, 0], 2);
  for (const y of [63.59, 74.22]) {
    p.block([x, y, 100], [57.6, 1.37, 46.84], ivory, "enamel", [0, 0, 0], 0.52);
  }
  for (let i = -4; i <= 4; i++) {
    p.block([x + i * 6, 69, 122.92], [0.91, 10.84, 1.73], carbon);
    if (i !== 4)
      p.block([x + i * 6 + 3, 71.47, 123.2], [4.18, 0.54, 0.38], i % 3 ? cyan : ochre, "lamp");
  }
  for (let i = -3; i <= 3; i++)
    p.block([x - s * 27.97, 69, 100 + i * 6], [1.71, 10.88, 0.89], ivory);
  p.block([x, 77.6, 100], [61, 6.78, 50.4], vermilion, "enamel", [0, 0, 0], 1.89);
  p.block([x, 81, 100], [57, 1.24, 46.4], ivory, "enamel", [0, 0, 0], 0.4);
  p.block([x, 55.08, 121.44], [47, 14, 1.62], carbon);
  p.add("enamel", sign(s > 0 ? "03" : "L", 9, white), ivory, [x, 55.04, 122.31]);
  for (const d of sides) {
    for (let i = 0; i < 3; i++)
      p.block([x + s * (14 + i * 4), 55 + d * 2.1, 122.55], [1.77, 5.3, 0.95], ochre, "lamp", [
        0,
        0,
        -s * d * 0.61,
      ]);
  }
  for (let i = 0; i < 5; i++) {
    p.block([x + 19 - i * 9.2, 82.26, 104], [7.8, 1.69, 18], steel);
    for (let j = 0; j < 8; j++)
      p.block([x + 19 - i * 9.2, 83.2, 96.8 + j * 2.04], [6.9, 0.46, 1.36], carbon);
  }
}

function mast(p: Parts, s: number) {
  const x = 164 * s;
  p.block([x, 69, 73], [24, 48, 36], steel, "enamel", [0, 0, 0], 1.17);
  p.block([x, 88, 75], [28, 11, 42], ivory, "enamel", [0, 0, 0], 0.83);
  for (const y of [96, 129, 165]) {
    const center = y + 15;
    const paint = y === 129 ? ivory : vermilion;
    for (const d of sides) {
      for (const z of [68, 81]) {
        p.drum([x + 6 * d, center, z], 1.6, 36.48, paint, "enamel", 1.4, 9);
        p.line(
          [
            [x + 6 * d, y - 1, z],
            [x - 6 * d, y + 29, z],
          ],
          0.83,
          steel,
        );
      }
      p.line(
        [
          [x + 6 * d, y - 1, 68],
          [x + 6 * d, y + 28, 81],
        ],
        0.78,
        carbon,
      );
    }
    p.block([x, y - 1, 74], [19, 3.5, 23], carbon);
    p.block([x, y, 74], [20, 2.21, 24], paint);
    p.block([x, y, 86.11], [15, 1.22, 1], ochre, "lamp");
  }
  p.drum([x, 196.28, 74], 10, 3, carbon, "enamel", 11, 12);
  p.drum([x, 199, 74], 6, 7, vermilion, "enamel", 5, 12);
  p.drum([x, 202.92, 74], 5.6, 3, ochre, "lamp", 5, 12);
  p.line(
    [
      [x, 201, 74],
      [x, 208, 74],
    ],
    0.37,
    steel,
  );
  for (const d of sides) {
    const x0 = (157 + d * 3) * s;
    p.line(
      [
        [x0, 129, 83],
        [x0 - 53 * s, 81, 120],
      ],
      0.42,
      carbon,
    );
  }
}

function messenger(x: number): Vec3 {
  return [x, 137 + 35 * (x / 164) ** 2, 81];
}

export function narrows(place: Place) {
  const p = new Parts();
  for (const s of sides) {
    pier(p, s);
    watch(p, s);
    mast(p, s);
  }
  const path = Array.from({ length: 33 }, (_, i) => messenger((i - 16) * 10.25));
  p.line(path, 0.55, carbon);
  p.line(
    path.map(([x, y, z]): Vec3 => [x, y + 9, z - 13]),
    0.47,
    steel,
  );
  for (let i = 2; i < 31; i += 2) {
    const [x, y, z] = path[i];
    p.line(
      [
        [x, y, z],
        [x, y + 9, z - 13],
      ],
      0.15,
      carbon,
    );
    p.drum([x, y, z], 1.63, 2.38, vermilion, "enamel", 1.26, 9);
    p.drum([x, y - 1.51, z], 1.29, 1.44, i % 4 ? cyan : ochre, "lamp", 1.17, 9);
  }
  place("narrows", p, [transform(arch(0, 0, 0), [0, heading, 0])]);
}

export function narrowsHulls(): Collider[] {
  const rows: Collider[] = [];
  function add(x: number, y: number, z: number, size: Vec3) {
    rows.push({ center: arch(x, y, z), size, yaw: heading });
  }
  for (const s of sides) {
    add(119 * s, 19, 111, [21, 41, 21]);
    add(158 * s, 17, 91, [12, 43, 54]);
    add(139 * s, 24, 61, [92, 22, 13]);
    add(145 * s, 43, 89, [110, 13, 78]);
    add(124 * s, 64, 109, [56, 37, 39]);
    add(164 * s, 70, 73, [26, 50, 37]);
    add(164 * s, 147, 74, [16, 109, 17]);
  }
  for (let i = -4; i <= 4; i++) {
    const [x, y, z] = messenger(36 * i);
    add(x, y + 4, z - 6, [36, 15 + Math.abs(i) * 2.6, 16]);
  }
  return rows;
}
