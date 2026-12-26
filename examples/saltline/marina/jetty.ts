import { torus, transform } from "@crystal/geometry";
import {
  blue,
  type Color,
  chrome,
  glass,
  gold,
  half,
  Model,
  milk,
  orange,
  seal,
  wood,
} from "./model.ts";

function bollard(m: Model, x: number, z: number) {
  m.column("plank", wood, [x, 0.229, z], 2.379, 0.214, 8);
  m.column("rubber", seal, [x, 1.051, z], 0.453, 0.229, 8);
  m.column("enamel", milk, [x, 1.417, z], 0.279, 0.246, 8, 0.06);
}

function boardwalk(m: Model, x: number, z: number, w: number, d: number) {
  m.block("rubber", seal, [x, 0.272, z], [w * 0.973, 0.532, d * 0.975]);
  m.block("plank", wood, [x, 0.646, z], [w, 0.234, d]);
  const long = w > d;
  for (const s of [-1, 1]) {
    const a = long ? x : x + s * w * 0.5,
      b = long ? z + s * d * 0.5 : z;
    m.block("enamel", milk, [a, 0.528, b], [long ? w : 0.11, 0.199, long ? 0.11 : d]);
    const n = Math.floor((long ? w : d) / 6.5);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n - 0.5;
      bollard(m, long ? x + t * w : a, long ? b : z + t * d);
    }
  }
}

function pavilion(m: Model, x: number, z: number, color: Color) {
  for (const s of [-1, 1]) {
    for (const d of [-1, 1])
      m.column("metal", chrome, [x + 2.82 * s, 2.413, z + 2.563 * d], 3.514, 0.085, 7);
    m.skin("canvas", color, 8, 4, (u, v) => [
      x + s * 3.74 * v,
      5.237 - 0.992 * v - 0.157 * Math.sin(Math.PI * u),
      z + (u - 0.5) * 6.972,
    ]);
    m.block("canvas", milk, [x + s * 3.74, 4.114, z], [0.115, 0.311, 6.962]);
    m.skin("canvas", milk, 1, 2, (u, v) => [
      x + (u - 0.5) * 7.429 * (1 - 0.999 * v),
      4.236 + 0.993 * v,
      z + s * 3.419,
    ]);
  }
  m.block("plank", wood, [x, 1.265, z], [1.288, 0.99, 4.231], 0.139);
  m.column("metal", chrome, [x, 6.05, z], 2.283, 0.057, 6);
  m.skin("canvas", orange, 7, 1, (u, v) => [
    x - 1.785 * u,
    7.205 - 0.814 * v,
    z + 0.241 * Math.sin(u * 6) - 0.844 * u,
  ]);
}

function equipment(m: Model, z: number) {
  const x = -44.095;
  m.column("enamel", milk, [x, 2.226, z], 3.223, 0.083, 7);
  m.line(
    "metal",
    chrome,
    [
      [x, 3.679, z],
      [x - 0.422, 4.062, z],
      [x - 1.143, 4.062, z],
    ],
    0.077,
  );
  m.oval("light", gold, [x - 1.118, 3.965, z], [0.269, 0.154, 0.241]);
  m.part(
    "enamel",
    orange,
    torus(0.464, 0.101, 22, 6),
    transform([x + 0.112, 1.883, z], [0, 0, half]),
  );
  for (const k of [-1, 1])
    m.block("canvas", milk, [x + 0.112, 1.883 + k * 0.464, z], [0.189, 0.213, 0.185]);
}

function office(m: Model) {
  const x = -46.074;
  m.block("enamel", milk, [x, 1.437, 0], [5.482, 1.347, 4.743], 0.136);
  m.block("glass", glass, [x, 2.923, 0], [5.347, 1.776, 4.643], 0.131);
  m.block("enamel", milk, [x, 3.82, 0], [5.625, 0.353, 4.918], 0.135);
  for (const s of [-1, 1]) {
    for (const z of [-2.25, -0.774, 0.774, 2.25])
      m.column("enamel", milk, [x + s * 2.646, 2.932, z], 1.808, 0.113, 8);
    m.block("plank", wood, [x + s * 2.959, 2.02, 0], [0.703, 0.148, 4.512]);
    m.block("enamel", orange, [x + s * 2.75, 1.528, 0], [0.068, 0.264, 4.612]);
    m.part(
      "enamel",
      orange,
      torus(0.376, 0.125, 22, 6),
      transform([x, 1.515, s * 2.521], [half, 0, 0]),
    );
  }
}

function wind(m: Model, x: number, z: number, s: number) {
  m.column("metal", chrome, [x, 4.61, z], 7.667, 0.077, 7);
  m.oval("light", gold, [x, 8.46, z], [0.117, 0.133, 0.117]);
  for (let i = 0; i < 5; i++) {
    m.skin("canvas", i % 2 ? milk : orange, 4, 8, (u, v) => {
      const t = (i + u) / 5,
        a = v * Math.PI * 2,
        r = 0.422 - 0.216 * t;
      return [
        x - 0.191 - 3.267 * t,
        7.927 - 0.287 * t * t + Math.cos(a) * r,
        z + s * t * 0.4 + Math.sin(a) * r,
      ];
    });
  }
  m.line(
    "metal",
    chrome,
    [
      [x, 7.671, z],
      [x - 0.238, 8.343, z],
    ],
    0.037,
  );
}

function mooring(m: Model, x: number, z: number) {
  m.column("enamel", orange, [x, 1.719, z], 2.342, 0.306, 9, 0.236);
  m.column("enamel", milk, [x, 2.304, z], 0.416, 0.288, 9);
  m.oval("light", gold, [x, 2.991, z], [0.203, 0.221, 0.203]);
  for (const s of [-1, 1]) {
    m.column("metal", chrome, [x + s * 0.632, 1.013, z], 0.426, 0.115, 7);
    m.line(
      "metal",
      chrome,
      [
        [x + s * 0.632, 1.186, z - 0.247],
        [x + s * 0.632, 1.186, z + 0.247],
      ],
      0.072,
    );
  }
}

export function jetty() {
  const m = new Model();
  boardwalk(m, -22.134, 0, 44.605, 3.87);
  boardwalk(m, -46.12, 0, 4.229, 65.487);
  for (const z of [-29.6, -10.14, 10.14, 29.6]) {
    boardwalk(m, -57.691, z, 19.008, 2.26);
    equipment(m, z);
    for (let i = 0; i < 4; i++) {
      const x = -49.32 - i * 4.238;
      for (const s of [-1, 1])
        m.part("rubber", seal, torus(0.396, 0.135, 14, 5), transform([x, 0.381, z + s * 1.139]));
    }
  }
  m.block("plank", wood, [-46.051, 0.694, 0], [8.771, 0.265, 9.818]);
  pavilion(m, -46.051, 0, blue);
  office(m);
  for (const s of [-1, 1]) {
    m.block("plank", wood, [-46.04, 0.649, 29.6 * s], [7.939, 0.25, 7.938]);
    pavilion(m, -46.04, 29.6 * s, orange);
    wind(m, -47.661, s * 24.071, s);
    for (const z of [10.14, 29.6]) mooring(m, -66.052, s * z);
    m.column("metal", chrome, [-16.783, 4.443, s * 1.731], 7.553, 0.077, 8);
    m.skin("canvas", s > 0 ? orange : blue, 9, 5, (u, v) => [
      -16.783 - u * 1.782,
      8.05 - v * 4.609 - 0.238 * u,
      s * 1.731 + 0.424 * Math.sin(u * 5 + v * 1.2),
    ]);
    for (let i = 0; i < 6; i++)
      m.column("plank", wood, [-4.1 - i * 6.8, 0.043, s * 1.72], 2.79, 0.224, 7);
    m.line(
      "metal",
      chrome,
      [
        [-3.931, 1.47, s * 1.723],
        [-38.23, 1.47, s * 1.723],
      ],
      0.064,
    );
  }
  return m.mesh();
}
