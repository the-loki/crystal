import { type Color, transform, tube, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import {
  amber,
  ash,
  black,
  chalk,
  concrete,
  Draft,
  enamel,
  iron,
  ochre,
  red,
  ribbon,
  sides,
  teal,
  warning,
  zinc,
} from "./draft.ts";
import { avenue } from "./paving.ts";
import type { Yard } from "./yard.ts";

type Span = readonly [Vec3, Vec3];
export const galleries: readonly Span[] = [
  [
    [-739, 31, 2286],
    [-732, 31, 2422],
  ],
  [
    [-274, 47, 2274],
    [-282, 47, 2397],
  ],
  [
    [269, 37, 2250],
    [287, 37, 2409],
  ],
];

function enclosed() {
  const d = new Draft();
  d.block([0, 0, 60], [13.24, 9.45, 120], chalk);
  d.block([0, 0.47, 60], [13.56, 4.24, 117], ribbon);
  d.block([0, 5.33, 60], [15.41, 1.73, 119], iron);
  d.block([0, -5.16, 60], [14.81, 1.69, 119], red);
  for (let i = 0; i < 12; i++) {
    const z = 5 + i * 10;
    for (const s of sides) {
      d.block([7.08 * s, 0.13, z], [0.84, 9.66, 0.93], teal);
      if (i % 3 === 0) d.block([6 * s, -6.29, z], [1, 0.72, 2.57], amber);
    }
  }
  for (const z of [7, 113]) d.block([0, -4, z], [18.27, 17.71, 12.43], enamel);
  return d.mesh();
}

function route(d: Draft, line: Vec3[], r: number, color: Color) {
  d.add(tube(line, r, 12), color);
}
function pipework() {
  const d = new Draft();
  for (const s of sides) {
    route(
      d,
      [
        [-1022, 63, 2171 + s * 5],
        [-944, 63, 2171 + s * 5],
        [-873, 63, 2171 + s * 5],
        [-775, 63, 2171 + s * 5],
        [-668, 63, 2171 + s * 5],
        [-529, 63, 2171 + s * 5],
        [-489, 73, 2184 + s * 5],
        [-424, 73, 2184 + s * 5],
        [-291, 73, 2196 + s * 5],
      ],
      2.96,
      s === 1 ? red : ash,
    );
    route(
      d,
      [
        [-572, 27, 2047 + s * 5],
        [-489, 27, 2061 + s * 5],
        [-410, 27, 2087 + s * 5],
        [-327, 27, 2087 + s * 5],
        [-302, 27, 2117 + s * 5],
        [-301, 27, 2198 + s * 5],
      ],
      3.18,
      iron,
    );
    route(
      d,
      [
        [-275, 112, 2227 + s * 5],
        [-208, 112, 2227 + s * 5],
        [-164, 117, 2212 + s * 5],
        [-109, 119, 2212 + s * 5],
        [-101, 118, 2212 + s * 5],
        [-95, 114, 2212 + s * 5],
        [-93, 108, 2212 + s * 5],
        [-93, 94, 2212 + s * 5],
      ],
      3.73,
      s === 1 ? chalk : teal,
    );
    route(
      d,
      [
        [96, 42, 2208 + s * 4],
        [134 + s * 1.6, 42, 2208 + s * 4],
        [162 + s * 4, 42, 2182 + s * 1.72],
        [162 + s * 4, 42, 2073 + s * 1.66],
        [180 + s * 1.66, 42, 2055 + s * 4],
        [262, 42, 2055 + s * 4],
        [371, 42, 2055 + s * 4],
        [421, 42, 2042 + s * 4],
      ],
      2.53,
      s === 1 ? teal : iron,
    );
    route(
      d,
      [
        [445, 42, 2011 + s * 5],
        [531, 42, 2011 + s * 5],
        [569, 42, 1977 + s * 5],
        [641, 42, 1977 + s * 5],
      ],
      3.92,
      s === 1 ? ochre : iron,
    );
  }
  for (const [x, z, h, across] of [
    [-878, 2171, 63],
    [-644, 2171, 63],
    [-359, 2189, 73],
    [-194, 2220, 116],
    [162, 2097, 42, true],
    [349, 2055, 42],
    [-335, 2087, 27],
  ] as const) {
    const support = (y: number, side: number): Vec3 =>
      across ? [x + side, y, z] : [x, y, z + side];
    const turn: Vec3 = [0, across ? Math.PI / 2 : 0, 0];
    d.block(support(h - 4, 0), [8.63, 3.98, 23.7], ash, turn);
    for (const s of sides) {
      d.block(support(h * 0.5 - 1, s * 8), [4.66, h, 4.18], concrete, turn);
      d.block(support(6, s * 8), [6.41, 12.14, 6.11], iron, turn);
      d.block(support(11, s * 8), [7.04, 3.47, 6.87], warning, turn);
      d.block(support(h - 2, s * 11.48), [5.72, 6.24, 3.21], ochre, turn);
    }
  }
  for (const x of [-74, 3, 80]) {
    d.beam([x, 137, 2133], [x, 125, 2212], 7.73, iron, 5.74);
    d.beam([x + 3.11, 140, 2133], [x + 3.11, 128, 2212], 1.46, ochre);
    d.beam([x - 3.44, 140, 2133], [x - 3.44, 128, 2212], 1.41, ochre);
  }
  for (const z of [2133, 2212]) {
    d.beam([-74, 103, z], [80, 103, z], 13.79, enamel, 6.72);
    d.beam([-73, 104, z], [79, 104, z], 14.16, black, 3.1);
    d.beam([-74, 108, z], [80, 108, z], 15.31, zinc, 1.64);
  }
  d.block([-933, 44.17, 2170.71], [28.72, 35.91, 22.76], red);
  d.block([-933, 29.71, 2170.71], [31.44, 8.61, 24.47], warning);
  d.block([-933, 24.37, 2170.71], [22.18, 5.76, 18.39], ash);
  return d.mesh();
}

function container() {
  const d = new Draft();
  d.block([0, 1.93, 0], [16.12, 3.87, 4.52], chalk);
  for (const e of sides) {
    d.block([8.21 * e, 1.94, 0], [0.31, 3.93, 4.62], ash);
    for (const s of sides) d.block([8.41 * e, 1.86, s * 1.39], [0.236, 3.42, 0.22], iron);
    for (let n = 0; n < 13; n++)
      d.block([n * 1.23 - 7.44, 1.93, 2.29 * e], [0.53, 3.48, 0.179], zinc);
  }
  return d.mesh();
}

function freight(yard: Yard) {
  const boxes: Instance[] = [];
  const liveries: Vec3[] = [
    [0.12, 0.54, 0.62],
    [1, 0.22, 0.081],
    [1, 0.71, 0.31],
    [0.36, 0.42, 0.414],
    [0.79, 0.791, 0.68],
  ];
  for (const [x, z, n, m] of [
    [312, 2174, 2, 7],
    [-573, 2307, 6, 4],
    [-121, 2292, 9, 5],
    [403, 2279, 7, 3],
    [-1128, 2248, 3, 8],
    [684, 2414, 3, 12],
  ]) {
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const number = (i * 11 + j * 41 + x * 3 - z + 34520) % 7;
        const tier = number === 1 ? 0 : (number % 3) + 1;
        const p = yard.ground(x + i * 17.64, z + j * 5.41);
        for (let k = 0; k < tier; k++) {
          const tint = liveries[(i + j * 2 + k + number) % liveries.length];
          boxes.push({ model: transform([p[0], p[1] + 0.13 + 3.99 * k, p[2]]), tint });
        }
      }
  }
  yard.add(container(), boxes, { range: 2600 });
}

export function pipes(yard: Yard) {
  const links = galleries.map(([[x, y, z], [u, , v]]) => {
    const p = yard.ground(x, z);
    return {
      model: transform(
        [p[0], p[1] + y, p[2]],
        [0, Math.atan2(u - x, v - z), 0],
        [1, 1, Math.hypot(u - x, v - z) / 120],
      ),
    };
  });
  const [cx, y, cz] = yard.ground(0, avenue);
  yard.add(pipework(), [{ model: transform([cx, y, cz - avenue]) }]);
  yard.add(enclosed(), links);
  freight(yard);
}
