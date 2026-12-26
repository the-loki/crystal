import { hull, launchHull, racer, rail } from "./hull.ts";
import {
  blue,
  chrome,
  glass,
  gold,
  Model,
  milk,
  mix,
  orange,
  path,
  seal,
  snow,
  type Vec3,
  wood,
} from "./model.ts";

export function launch() {
  const m = new Model();
  hull(m, launchHull, blue, 19);
  m.block("enamel", milk, [0, 1.128, 0.432], [2.419, 0.57, 5.72], 0.183);
  m.block("glass", glass, [0, 1.766, 0.544], [2.283, 0.9, 3.6], 0.226);
  m.block("enamel", snow, [0, 2.273, 0.154], [2.554, 0.169, 4.177], 0.066);
  m.block("canvas", orange, [0, 1.297, -3.177], [1.853, 0.416, 1.017], 0.155);
  for (const side of [-1, 1]) {
    m.line(
      "metal",
      chrome,
      [
        [side * 1.07, 1.234, 2.807],
        [side * 1.07, 2.247, 1.905],
      ],
      0.064,
    );
    m.line(
      "metal",
      chrome,
      [
        [side * 1.048, 1.179, -2.375],
        [side * 1.048, 2.273, -1.842],
      ],
      0.069,
    );
    m.block("rubber", seal, [side * 0.375, 0.704, -5.189], [0.586, 0.897, 0.659], 0.137);
  }
  rail(m, launchHull, 0.614, 0.979, 4, 0.55, 0.03);
  return m.mesh();
}

export function sloop() {
  const m = new Model();
  hull(m, racer, snow, 23);
  m.block("enamel", milk, [0, 1.558, 0.105], [3.127, 0.671, 7.486], 0.216);
  m.block("glass", glass, [0, 1.798, 0.17], [3.181, 0.377, 6.192], 0.127);
  m.block("plank", wood, [0, 2.046, 0.019], [3.144, 0.205, 6.747], 0.079);
  m.column("metal", chrome, [0, 10.984, 1.157], 19.212, 0.093, 8, 0.04);
  m.line(
    "metal",
    chrome,
    [
      [0, 3.475, 1.157],
      [0, 3.748, -6.165],
    ],
    0.098,
  );
  m.line(
    "metal",
    chrome,
    [
      [0, 20.531, 1.157],
      [0, 1.848, 8.083],
    ],
    0.025,
  );
  m.line(
    "metal",
    chrome,
    [
      [0, 20.531, 1.157],
      [0, 1.298, -7.923],
    ],
    0.025,
  );
  for (const y of [9.13, 15.299]) m.block("metal", chrome, [0, y, 1.158], [3.078, 0.085, 0.109]);
  for (const s of [-1, 1]) {
    m.line(
      "metal",
      chrome,
      [
        [0, 20.537, 1.156],
        [s * 1.721, 9.13, 1.156],
        [s * 1.872, 1.313, 0.221],
      ],
      0.028,
    );
    m.line(
      "rubber",
      seal,
      [
        [s * 1.377, 1.12, -6.932],
        [s * 1.377, 2.586, -6.251],
        [s * 0.87, 2.891, -6.172],
      ],
      0.065,
    );
  }
  m.block("canvas", blue, [0, 2.923, -5.773], [2.247, 0.145, 1.388], 0.071);
  m.oval("light", gold, [0, 20.601, 1.157], [0.115, 0.115, 0.115]);
  m.skin("canvas", orange, 8, 2, (u, v) => [
    u * 0.899 + 0.161 * Math.sin(u * 6.8),
    20.354 - 0.562 * v - 0.091 * u,
    1.15 - 1.358 * u,
  ]);
  return m.mesh();
}

export function sails() {
  const m = new Model();
  const panel = (u: number, v: number, side: number): Vec3 => {
    const aft = side < 0;
    const width = (1 - v ** 1.188) * (aft ? 7.365 : 6.722) + 0.032;
    const billow = Math.sin(u * Math.PI) ** 0.784;
    const y = mix(aft ? 3.616 : 2.318, 20.297, v) + (1 - v) * 0.61 * u * u;
    const z = 1.157 + side * (0.154 + u * width);
    return [(billow + 0.572 * u) * width * 0.206, y, z];
  };
  for (const side of [-1, 1]) m.skin("canvas", snow, 16, 17, (u, v) => panel(u, v, side));
  return m.mesh();
}

export function cover() {
  const m = new Model();
  const cover = (u: number, v: number): Vec3 => {
    const r = 0.152 + 0.263 * Math.sin(u * Math.PI) ** 0.483;
    const a = v * 2 * Math.PI;
    return [r * Math.cos(a), 3.697 + 0.291 * u + r * Math.sin(a), 1.127 - u * 7.103];
  };
  m.skin("canvas", snow, 12, 8, cover);
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6;
    m.line(
      "canvas",
      milk,
      path(8, (v) => cover(a, v)),
      0.032,
    );
  }
  m.skin("canvas", snow, 4, 5, (u, v) => [
    0.184 * Math.sin(Math.PI * u),
    4.12 + 2.31 * v,
    1.106 - 3.283 * (1 - v) * u,
  ]);
  return m.mesh();
}

export function buoy() {
  const m = new Model();
  m.column("rubber", seal, [0, 0.19, 0], 0.563, 0.767, 13, 0.651);
  m.column("enamel", orange, [0, 0.84, 0], 1.13, 0.657, 13, 0.246);
  m.column("enamel", milk, [0, 0.87, 0], 0.233, 0.477, 13, 0.394);
  m.column("metal", chrome, [0, 1.691, 0], 0.772, 0.084, 7);
  m.oval("light", gold, [0, 2.116, 0], [0.144, 0.216, 0.144]);
  return m.mesh();
}

export function gull(wing = false) {
  const m = new Model();
  if (wing) {
    const upper = (u: number) => 0.129 * Math.sin(Math.PI * u) - 0.039 * u ** 4;
    const outline = (u: number) => 0.155 * (1 - u ** 2) + 0.007;
    const arc = (u: number) => 0.043 + 0.165 * Math.sin(u * Math.PI) - 0.245 * u;
    for (const [a, b, color] of [
      [0, 0.763, milk],
      [0.763, 1, blue],
    ] as const) {
      m.skin("canvas", color, 8, 3, (u, v) => {
        const t = mix(a, b, u);
        return [
          t * 0.849,
          upper(t) + 0.044 * Math.sin(v * Math.PI),
          arc(t) + (v - 0.5) * outline(t) * 2,
        ];
      });
    }
    m.line(
      "canvas",
      chrome,
      path(10, (t) => [0.849 * t, upper(t), arc(t) + outline(t)]),
      0.012,
      4,
    );
  } else {
    m.oval("canvas", snow, [0, 0, 0], [0.073, 0.074, 0.307]);
    m.oval("canvas", snow, [0, 0.039, 0.241], [0.073, 0.074, 0.105]);
    m.line(
      "enamel",
      gold,
      [
        [0, 0.032, 0.323],
        [0, 0.017, 0.43],
      ],
      0.019,
      5,
    );
    m.skin("canvas", milk, 2, 2, (u, v) => [
      (u - 0.5) * (0.122 + 0.154 * v),
      0.036 * v,
      -0.173 - 0.224 * v,
    ]);
  }
  return m.mesh();
}
