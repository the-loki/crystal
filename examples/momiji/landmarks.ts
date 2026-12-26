import { lathe, roundedBox, tube } from "@crystal/geometry";
import { ball, type Model, pole, type Vec3, zero } from "./model.ts";
import { coal, gilt, lacquer, lantern, pagoda, pearl, umber } from "./pagoda.ts";

export const sites = [
  { name: "五重塔", at: [-4.95, 4.58, 0.37], eye: [1.9, 4.6, 10.6], look: [-4.98, 5.28, -0.8] },
  { name: "朱雀桥", at: [3.28, 3.56, 3.96], eye: [0.82, 2.68, 12.8], look: [2.99, 2.43, 2.8] },
  { name: "浮灯门", at: [9.25, 4.98, 1.12], eye: [5.2, 3.88, 13.75], look: [9.25, 3.4, 1.1] },
] as const;
const stone: Vec3 = [0.28, 0.257, 0.226];
const rock = roundedBox([1, 1, 1], 0.055, 1);
const postTop = lathe(
  [
    [0.117, 0],
    [0.11, 0.064],
    [0.052, 0.08],
    [0.035, 0.12],
    [0.095, 0.15],
    [0.072, 0.236],
    [0, 0.312],
  ],
  10,
);
const pedestal = lathe(
  [
    [0.31, 0],
    [0.41, 0.13],
    [0.38, 0.21],
    [0.23, 0.32],
    [0.134, 0.46],
    [0.12, 0.81],
    [0.181, 0.94],
    [0.36, 1.02],
    [0.34, 1.1],
    [0, 1.11],
  ],
  8,
);
const cap = lathe(
  [
    [0.21, 0],
    [0.52, 0.045],
    [0.46, 0.14],
    [0.29, 0.17],
    [0.14, 0.23],
    [0.13, 0.26],
    [0.08, 0.33],
    [0.153, 0.38],
    [0.102, 0.49],
    [0, 0.53],
  ],
  8,
);

export function stoneLamp(m: Model, position: Vec3, size = 1) {
  const a = m.group(position, Math.PI / 8, size);
  a.place(pedestal, zero, 1, stone, "stone");
  a.place(cap, [0, 1.565, 0], 1, stone, "stone");
  a.block([0, 1.31, 0], [0.36, 0.44, 0.36], [1, 0.39, 0.076], "solid", zero, 2.5);
  for (const x of [-0.204, 0.204])
    for (const z of [-0.204, 0.204]) a.block([x, 1.31, z], [0.094, 0.484, 0.094], stone, "stone");
}
export function archHeight(s: number) {
  return 0.77 + 1.49 * (1 - s * s);
}
const bridgeHalf = 5.65;
const bridgeCenter: Vec3 = [3.28, 0, 2.74];

function rail(m: Model, z: number) {
  const count = 16;
  for (let i = 0; i <= count; i++) {
    const t = (2 * i) / count - 1,
      x = t * bridgeHalf;
    const h = archHeight(t),
      tall = i % 4 === 0;
    m.place(
      pole,
      [x, h + 0.413, z],
      [tall ? 0.105 : 0.064, tall ? 1.05 : 0.85, tall ? 0.105 : 0.064],
      lacquer,
      "wood",
    );
    if (tall) {
      m.place(postTop, [x, h + 0.91, z], 1, gilt, "metal");
      m.place(pole, [x, h + 0.082, z], [0.12, 0.177, 0.12], coal, "metal");
      if (i !== 8) {
        m.place(pole, [x, h + 1.41, z], [0.033, 0.53, 0.033], coal, "metal");
        lantern(m, x, h + 1.58, z, 0.88, false);
        m.place(cap, [x, h + 1.89, z], 0.68, coal, "metal");
      }
    }
  }
  for (const [height, radius] of [
    [0.17, 0.058],
    [0.47, 0.044],
    [0.732, 0.08],
    [0.813, 0.035],
  ]) {
    const stations = Array.from({ length: 35 }, (_, i): Vec3 => {
      const t = (i / 17 - 1) * 1.027;
      return [t * bridgeHalf, archHeight(t) + height, z];
    });
    m.place(tube(stations, radius, 9), zero, 1, height > 0.8 ? coal : lacquer, "wood");
  }
}
function bridge(m: Model) {
  const a = m.group(bridgeCenter, -0.088);
  for (let i = 0; i < 60; i++) {
    const t = (i + 0.5) / 30 - 1;
    const h = archHeight(t);
    const angle = Math.atan((-2 * 1.49 * t) / bridgeHalf);
    const rotation: Vec3 = [0, 0, angle];
    a.block(
      [t * bridgeHalf, h, 0],
      [0.182 / Math.cos(angle), 0.091, 2.33],
      i % 4 ? [0.34, 0.126, 0.045] : [0.42, 0.195, 0.084],
      "wood",
      rotation,
    );
    for (const z of [-1.025, 1.025]) {
      a.block([t * bridgeHalf, h - 0.249, z], [0.22, 0.39, 0.14], lacquer, "wood", rotation);
      a.block([t * bridgeHalf, h - 0.444, z], [0.22, 0.065, 0.17], coal, "wood", rotation);
      if (i % 2 === 0) a.place(ball, [t * bridgeHalf, h - 0.22, z * 1.08], 0.046, gilt, "metal");
    }
    if (i % 4 === 0)
      a.block([t * bridgeHalf, h - 0.257, 0], [0.113, 0.22, 2.67], umber, "wood", rotation);
  }
  for (const s of [-1, 1]) {
    rail(a, 1.03 * s);
    for (const z of [-0.85, 0.85]) {
      a.place(pole, [s * 3.92, 0.435, z], [0.18, 1.865, 0.18], umber, "wood");
      a.beam([s * 3.9, 0.1, z], [s * 2.6, 1.55, z], 0.105, umber);
      a.place(rock, [s * 5.92, 0.282, z], [1.07, 0.87, 0.845], stone, "stone");
    }
  }
}

function torii(m: Model) {
  const width = 1.702;
  for (const s of [-1, 1]) {
    m.beam([2 * s, 0, 0], [width * s, 5.36, 0], 0.255, lacquer);
    m.place(pole, [1.98 * s, 0.32, 0], [0.318, 0.803, 0.318], coal, "metal");
    m.place(pole, [width * s, 5.065, 0], [0.36, 0.238, 0.36], coal, "metal");
    m.place(pole, [1.96 * s, 0.815, 0], [0.267, 0.085, 0.267], gilt, "metal");
    m.place(pole, [1.738 * s, 4.725, 0], [0.266, 0.089, 0.266], gilt, "metal");
    lantern(m, 2.375 * s, 4.31, 0, 1.09);
    m.place(pole, [2.375 * s, 4.86, 0], [0.034, 0.47, 0.034], coal);
  }
  m.block([0, 4.08, 0], [5.645, 0.321, 0.334], lacquer);
  m.block([0, 4.6, 0], [0.281, 1.133, 0.276], lacquer);
  m.block([0, 4.696, 0.173], [0.731, 1.163, 0.124], gilt, "metal");
  m.block([0, 4.696, 0.251], [0.633, 1.067, 0.067], [0.013, 0.049, 0.053]);
  for (let i = 0; i < 3; i++)
    m.block([0, 4.419 + i * 0.255, 0.292], [0.17, 0.17, 0.019], gilt, "metal", [0, 0, Math.PI / 4]);
  for (let i = 0; i < 17; i++) {
    const t = (i - 8) / 8;
    const angle = Math.atan(t ** 3 * 0.372);
    const x = 3.14 * t;
    const rise = 0.293 * t ** 4;
    m.block([x, 5.32 + rise, 0], [0.43, 0.354, 0.456], lacquer, "wood", [0, 0, angle]);
    m.block([x, 5.547 + rise, 0], [0.431, 0.196, 0.755], coal, "tile", [0, 0, angle]);
    m.block([x, 5.421 + rise, 0], [0.432, 0.052, 0.627], gilt, "metal", [0, 0, angle]);
  }
  const rope: Vec3[] = [];
  for (let i = -12; i <= 12; i++) {
    const t = i / 12;
    const y = 3.295 + 0.532 * t * t;
    rope.push([t * 1.83, y, 0.143]);
    if (Math.abs(i) > 9 || i % 3) continue;
    m.place(pole, [t * 1.83, y - 0.158, 0.143], [0.041, 0.355, 0.041], gilt, "wood");
    for (let j = 0; j < 3; j++)
      m.block(
        [t * 1.83 + 0.076 * (j % 2), y - 0.273 - j * 0.091, 0.17],
        [0.14, 0.16, 0.026],
        pearl,
        "solid",
        [0, 0, j % 2 ? -0.48 : 0.48],
      );
  }
  m.place(tube(rope, 0.061, 8), zero, 1, [0.61, 0.376, 0.126], "wood");
}
function platform(m: Model) {
  m.place(rock, [0, 0.93, 0], [6.111, 0.88, 6.05], stone, "stone");
  for (let i = 0; i < 4; i++) {
    const side = m.group(zero, (i * Math.PI) / 2);
    for (let row = 0; row < 3; row++) {
      for (let j = -3; j <= 3; j++) {
        const x = j * 0.87 + (row % 2) * 0.075;
        side.place(
          rock,
          [x, 0.759 + row * 0.289, 3.053],
          [0.86, 0.29, 0.232],
          (j + row) % 3 ? stone : [0.216, 0.211, 0.194],
          "stone",
        );
      }
    }
    side.block([0, 1.515, 3], [6.49, 0.13, 0.43], stone, "stone");
  }
  for (let i = 0; i < 7; i++)
    m.place(rock, [0, 1.426 - i * 0.128, 3.26 + i * 0.28], [2.552, 0.231, 0.391], stone, "stone");
  for (const x of [-2.21, 2.21]) stoneLamp(m, [x, 1.514, 2.631], 0.812);
}

export function landmarks(model: Model) {
  const tower = model.group([-5.4, 0, -2.86], -0.169);
  platform(tower);
  pagoda(tower.group([0, 1.505, 0]));
  bridge(model);
  torii(model.group([9.27, 0.716, 1.121], -0.205));
  for (let i = 0; i < 11; i++) {
    const z = -0.02 - i * 0.766;
    model.place(rock, [9.3, 0.58, z], [4.212, 0.211, 0.756], stone, "stone");
    if (i % 3 === 0)
      for (const sign of [-1, 1]) stoneLamp(model, [9.3 + sign * 2.35, 0.839, z], 0.838);
  }
  for (const [x, z, scale] of [
    [-10, 3.01, 0.91],
    [-7, 2.8, 0.78],
    [-2.3, 3.95, 0.94],
    [8.65, 4.27, 0.853],
    [10.84, 4.34, 1.19],
  ])
    stoneLamp(model, [x, 0.572, z], scale);
}
