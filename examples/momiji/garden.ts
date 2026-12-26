import { randomStream } from "@crystal/engine";
import { surface } from "@crystal/geometry";
import { type Model, occluder, tau, type Vec3, white } from "./model.ts";
import { height, noise } from "./mountains.ts";
import { cedar, mapleColors, redMaple, shrubs } from "./trees.ts";

type Random = () => number;
const shore = occluder(
  surface(
    68,
    8,
    (u, v) => {
      const a = u * tau;
      const r = v * (0.994 + 0.047 * Math.sin(7 * a) + 0.031 * Math.sin(13 * a));
      return [
        Math.cos(a) * r,
        0.936 + 0.045 * Math.sin(8 * a) * v - 1.46 * v ** 11,
        Math.sin(a) * r,
      ];
    },
    (_, v) => [0.246 - 0.16 * v, 0.283 - 0.178 * v, 0.112 - 0.06 * v],
  ),
);
const boulder = surface(
  11,
  7,
  (u, v) => {
    const a = u * tau,
      b = (v * 0.99 + 0.005) * Math.PI;
    const k = 0.814 + noise(4 * Math.cos(a), 3 * v + Math.sin(a)) * 0.28;
    const squish = (t: number) => Math.sign(t) * Math.abs(t) ** 0.721;
    return [
      squish(Math.sin(b) * Math.cos(a)) * k,
      squish(Math.cos(b)) * k,
      squish(Math.sin(b) * Math.sin(a)) * k,
    ];
  },
  (_u, v) => [0.734 + 0.27 * v, 0.897 + 0.11 * v, 0.742 + 0.29 * v, 0.979 - 0.52 * v],
);
const reed = surface(
  1,
  4,
  (u, v) => [(u - 0.5) * (0.075 - 0.073 * v), v, v * v * 0.56],
  (_u, v) => [0.123 + 0.21 * v, 0.131 + 0.27 * v, 0.035 + 0.048 * v],
);

const islands = [
  [-5.19, -2.1, 6.74, 6.22, 0.843],
  [10.51, -1.77, 4.69, 6.78, 0.843],
  [-15.76, 0.88, 5.54, 5.99, 1.44],
  [0.9, -14.56, 12.1, 4.918, 1.937],
  [-12, -11.89, 6.96, 5.83, 2.835],
  [16, -8.5, 6.8, 6.614, 2.261],
  [15.1, 13.8, 5.176, 5.01, 1.554],
  [-7.31, 14.39, 4.98, 3.36, 0.938],
  [-19, -16.9, 12, 6.1, 3],
  [22.7, 2.49, 8, 8.931, 3.16],
];
const moss: Vec3[] = [
  [0.134, 0.248, 0.043],
  [0.126, 0.197, 0.071],
  [0.251, 0.292, 0.071],
  [0.325, 0.26, 0.048],
];
function island(m: Model, random: Random, point: number[]) {
  const [x, z, rx, rz, h] = point;
  m.place(shore, [x, 0, z], [rx, h, rz], white, "stone");
  const count = Math.floor((rx + rz) * 4.46);
  for (let i = 0; i < count; i++) {
    const t = (i / count) * tau;
    const dx = Math.cos(t) * rx,
      dz = Math.sin(t) * rz;
    const scale = 0.325 + random() * 0.53;
    const shade = 0.13 + 0.183 * random();
    const rock: Vec3 = [shade * 0.818, shade * 0.884, shade * 0.923];
    const radial = 0.854 + 0.162 * random();
    m.place(
      boulder,
      [x + dx * radial, 0.206, z + dz * radial],
      [scale * 1.161, scale * 0.68 + h * 0.239, scale],
      rock,
      "stone",
      [random() * 0.35, random() * tau, random() * 0.23],
    );
    const bank = 0.721 + 0.169 * random();
    const y = h * 0.77 + 0.224 * random();
    const bushes = random() > 0.179;
    if (bushes) shrubs(m, random, [x + dx * bank, y, z + dz * bank], scale * 0.91, moss[i % 4]);
    if (i % 3 === 0) {
      const a = x + dx * 1.016,
        b = z + dz * 1.016;
      for (let j = 0; j < 8; j++)
        m.place(
          reed,
          [a + random() * 0.252, -0.033, b + random() * 0.354],
          0.35 + random() * 0.68,
          white,
          "foliage",
          [0.09, j * 2.4, 0.093],
        );
    }
  }
}
function pines(m: Model, random: Random) {
  for (let i = 0; i < 1762; i++) {
    const a = random() * tau,
      d = 20.59 + random() * 50;
    const x = Math.cos(a) * d,
      z = Math.sin(a) * d;
    const y = height(x, z);
    if (y < -0.42 || y > 14.69) continue;
    const size = 0.27 + random() * 0.714;
    const tint: Vec3 = random() > 0.53 ? [0.028, 0.117, 0.097] : [0.053, 0.132, 0.102];
    m.place(cedar, [x, y - 0.984, z], [size, size * (1 + random() * 0.62), size], tint, "foliage", [
      0,
      random() * tau,
      0.036,
    ]);
  }
  for (let i = 0; i < 270; i++) {
    const x = -29 + random() * 54,
      z = -12.53 - random() * 6.125;
    const size = 0.468 + random() * 1.097;
    m.place(
      cedar,
      [x, 0.145, z],
      [size, size * (1 + random() * 0.24), size],
      [0.032, 0.082, 0.071],
      "foliage",
      [0, random() * tau, 0],
    );
  }
}
const accents = [
  [-12.35, 0.76, 2.55, 1.74, 0],
  [-10.2, 0.71, 0.61, 1.14, 1],
  [-8.91, 0.61, 2.368, 0.84, 4],
  [-1.996, 0.673, -0.2, 0.798, 3],
  [0.57, 0.681, -1.283, 1.19, 1],
  [-1.28, 0.851, -5.2, 1.26, 2],
  [5.38, 0.676, -3.1, 1.244, 0],
  [13.35, 0.642, 0.24, 1.33, 1],
  [13.03, 0.672, 2.09, 1.071, 4],
  [-8.861, 0.907, 14.98, 1.941, 0],
  [17, 1, 13.48, 1.79, 1],
  [-3.78, 0.697, 14.14, 1.061, 3],
  [12.28, 0.435, 13.819, 0.69, 0],
  [-11.95, 1.516, -4.39, 1.81, 4],
];
function forest(m: Model, random: Random) {
  for (const [x, y, z, s, index] of accents) redMaple(m, random, [x, y, z], s, mapleColors[index]);
  for (let i = 0; i < 114; i++) {
    const x = random() * 51 - 25,
      z = -10.857 - random() * 4.68;
    const s = 0.488 + random() * 0.863;
    const col = mapleColors[i % 6];
    for (let j = 0; j < 5; j++)
      shrubs(m, random, [x + random() * 1.781, s * 2 + random() * 2.46, z], s, col);
  }
}
function shallows(m: Model, random: Random) {
  for (const [x, z] of [
    [-5, 6.873],
    [10.9, 7.38],
    [0.8, 13.48],
    [11.74, 12.267],
    [-9.7, 4.86],
  ]) {
    for (let j = 0; j < 12; j++) {
      const s = 0.17 + random() * 0.613;
      m.place(
        boulder,
        [x + random() * 2.52, -0.068, z + random() * 1.44],
        [s, s * 0.653, s * 0.664],
        [0.129, 0.137, 0.115],
        "stone",
        [0.21, random() * tau, 0],
      );
    }
  }
}
export function garden(m: Model, seed = 732) {
  const random = randomStream(seed);
  for (const dimensions of islands) island(m, random, dimensions);
  pines(m, random);
  forest(m, random);
  shallows(m, random);
}
