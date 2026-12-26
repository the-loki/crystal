import { lathe, type MeshPart, merge, surface, torus, tube } from "@crystal/geometry";
import { ball, brick, type Model, occluder, pole, tau, type Vec3, white, zero } from "./model.ts";

export const lacquer: Vec3 = [0.62, 0.043, 0.014];
export const umber: Vec3 = [0.125, 0.031, 0.019];
export const gilt: Vec3 = [1.12, 0.55, 0.075];
export const coal: Vec3 = [0.035, 0.029, 0.032];
export const pearl: Vec3 = [0.94, 0.75, 0.49];
const teal: Vec3 = [0.04, 0.14, 0.153];
const bell = lathe(
  [
    [0, -0.6],
    [0.5, -0.6],
    [0.37, -0.43],
    [0.31, 0.1],
    [0.28, 0.19],
    [0, 0.32],
  ],
  12,
);
const ring = torus(1, 0.11, 24, 6);
const beacon = lathe(
  [
    [0, 0],
    [0.21, 0.02],
    [0.27, 0.17],
    [0.24, 0.54],
    [0.17, 0.65],
    [0, 0.66],
  ],
  14,
);

export function lantern(m: Model, x: number, y: number, z: number, size: number, red = true) {
  const spot = m.group([x, y, z], 0, size);
  const color: Vec3 = red ? [1, 0.103, 0.012] : [1, 0.49, 0.12];
  spot.place(beacon, [0, -0.33, 0], 1, color, "solid", zero, red ? 1.1 : 1.65);
  for (const sign of [-1, 1])
    spot.place(pole, [0, 0.315 * sign, 0], [0.205, 0.076, 0.205], coal, "metal");
  spot.place(pole, [0, -0.5, 0], [0.036, 0.31, 0.036], gilt, "solid");
}
const ribs = 54;
function rise(x: number, z: number) {
  return 0.43 * (1 - z) ** 2.15 + 0.072 * Math.abs(x) ** 3 + 0.072 * (Math.abs(x) * z) ** 6;
}
function roofPanel() {
  const parts: MeshPart[] = [];
  const point = (u: number, v: number): Vec3 => {
    const z = 1 - v * 0.976,
      x = (u * 2 - 1) * z;
    return [x, rise(x, z), z];
  };
  const roof = surface(ribs, 12, point, (u, v) => [
    0.034 + 0.03 * v,
    0.087 + 0.05 * v,
    0.103 + 0.035 * v,
    0.84 + 0.16 * u,
  ]);
  const path = (x: number, y: number) =>
    Array.from({ length: 37 }, (_, i): Vec3 => {
      const s = i / 18 - 1;
      return [s, rise(s, 1) + y, x];
    });
  for (let i = 0; i <= ribs; i++) {
    const stations = Array.from({ length: 9 }, (_, j): Vec3 => {
      const [x, y, z] = point(i / ribs, j / 8);
      return [x, y + 0.003, z];
    });
    const edge = i === 0 || i === ribs;
    parts.push({
      mesh: tube(
        stations,
        (t) => (edge ? 0.023 : 0.008 * (1 - t * 0.8)),
        edge ? 9 : 5,
        edge ? [0.103, 0.244, 0.217] : [0.071, 0.15, 0.164],
      ),
    });
  }
  parts.push({ mesh: tube(path(1, -0.014), 0.025, 8, teal) });
  parts.push({ mesh: tube(path(1.024, -0.02), 0.0045, 6, gilt) });
  parts.push({ mesh: tube(path(0.97, -0.05), 0.02, 8, lacquer) });
  parts.push({ mesh: tube(path(0.986, -0.052), 0.005, 6, pearl) });
  const horn: Vec3[] = [
    [0.89, rise(0.89, 0.89), 0.89],
    [1, 0.149, 1],
    [1.052, 0.196, 1.052],
    [1.064, 0.237, 1.064],
  ];
  parts.push({ mesh: tube(horn, (t) => 0.031 - 0.026 * t, 10, gilt) });
  return { roof: occluder(roof), trim: merge(parts) };
}
const panel = roofPanel();
const shell = occluder(brick);

function eave(m: Model, r: number, y: number) {
  m.place(panel.roof, [0, y, 0], r, white, "tile");
  m.place(panel.trim, [0, y, 0], r, white, "tile");
  for (let i = 0; i < ribs; i++) {
    const f = (2 * i) / ribs - 1;
    const h = y + r * rise(f, 1);
    m.place(
      pole,
      [f * r, h - 0.004 * r, 1.021 * r],
      [0.014 * r, 0.015 * r, 0.014 * r],
      teal,
      "tile",
      [Math.PI / 2, 0, 0],
    );
    m.place(
      pole,
      [f * r, h - 0.004 * r, 1.03 * r],
      [0.0065 * r, 0.003 * r, 0.0065 * r],
      gilt,
      "metal",
      [Math.PI / 2, 0, 0],
    );
    const x = f * r * 0.942;
    m.block(
      [x, h - 0.079 * r, 0.837 * r],
      [0.015 * r, 0.018 * r, 0.21 * r],
      i % 3 === 0 ? pearl : lacquer,
    );
  }
  const top = y + r * 0.04;
  m.place(pole, [0.935 * r, top, 0.935 * r], [0.014, r * 0.16, 0.014], gilt, "metal");
  m.place(bell, [0.935 * r, top - 0.081 * r, 0.935 * r], 0.235, gilt, "metal");
  m.place(ball, [0.935 * r, top - 0.081 * r - 0.17, 0.935 * r], [0.035, 0.088, 0.035], lacquer);
}

function lattice(m: Model, r: number) {
  const w = r * 0.472;
  const z = w + 0.014;
  m.place(shell, [0, 0.8, w], [2 * w, 1.33, 0.04], umber, "wood");
  for (let i = -2; i <= 2; i++) {
    const mid = i * w * 0.398;
    m.block(
      [mid, 0.86, z],
      [0.36 * w, 1.1, 0.036],
      [1, 0.42, 0.108],
      "solid",
      zero,
      i === 0 ? 0.78 : 0.42,
    );
    for (let s = -2; s <= 2; s++)
      m.block([mid + s * w * 0.068, 0.86, z + 0.034], [0.022, 1.14, 0.027], umber);
    for (const y of [0.4, 0.66, 1.03, 1.15, 1.26])
      m.block([mid, y, z + 0.038], [0.36 * w, 0.026, 0.027], umber);
  }
  for (let i = 0; i <= 5; i++) {
    const x = (i * 0.4 - 1) * w;
    m.place(pole, [x, 0.84, z + 0.072], [0.091, 1.73, 0.091], lacquer, "wood");
    for (const y of [0.19, 1.36])
      m.place(pole, [x, y, z + 0.072], [0.1, 0.083, 0.1], gilt, "metal");
    for (let j = 0; j < 3; j++) {
      m.block(
        [x, 1.33 + 0.12 * j, 0.61 * r + j * 0.08],
        [0.23 + 0.11 * j, 0.097, 0.5 + 0.18 * j],
        j === 1 ? teal : lacquer,
      );
      m.block([x, 1.33 + 0.12 * j, 0.61 * r + 0.259 + j * 0.17], [0.15, 0.072, 0.048], pearl);
    }
  }
  m.block([0, 1.185, z + 0.128], [2.06 * w, 0.095, 0.132], lacquer);
  m.block([0, 1.48, z + 0.165], [2.34 * w, 0.165, 0.16], lacquer);
}
function balcony(m: Model, r: number) {
  const z = 0.626 * r;
  for (let i = -8; i <= 8; i++) {
    const h = i % 4 === 0 ? 0.57 : 0.38;
    m.block([(i * z) / 8, h * 0.5, z], [0.059, h, 0.059], lacquer);
    if (i % 4 === 0) m.place(ball, [(i * z) / 8, h, z], 0.069, gilt, "metal");
  }
  for (const y of [0.158, 0.396]) m.block([0, y, z], [2.06 * z, 0.05, 0.046], lacquer);
  m.block([0, 0.458, z], [2.08 * z, 0.042, 0.062], coal);
  m.block([0, 0.032, z], [2.08 * z, 0.079, 0.136], lacquer);
}
function finial(m: Model) {
  m.place(pole, [0, 1, 0], [0.046, 2.06, 0.046], gilt, "metal");
  m.place(ball, [0, 0.064, 0], [0.256, 0.19, 0.256], teal, "metal");
  for (let i = 0; i < 9; i++)
    m.place(ring, [0, 0.32 + i * 0.135, 0], 0.22 - 0.011 * i, gilt, "metal");
  m.place(ball, [0, 1.68, 0], [0.16, 0.24, 0.16], gilt, "metal");
  m.place(ball, [0, 1.94, 0], 0.08, gilt, "solid", zero, 0.5);
}

export function pagoda(m: Model) {
  let height = 0;
  for (let i = 0; i < 5; i++) {
    const r = 3.52 - 0.28 * i;
    const scale = 1 - 0.056 * i;
    const level = m.group([0, height, 0], 0, scale);
    const span = r / scale;
    level.place(shell, [0, 0.014, 0], [1.32 * span, 0.22, 1.32 * span], umber, "wood");
    level.place(shell, [0, -0.133, 0], [1.17 * span, 0.09, 1.17 * span], teal, "wood");
    for (let face = 0; face < 4; face++) {
      const side = level.group(zero, (face * tau) / 4);
      eave(side, span, 1.6);
      lattice(side, span);
      if (i) balcony(side, span);
      for (const sign of [-1, 1])
        lantern(side, sign * 0.405 * span, 1.016, 0.58 * span, 0.59, i % 2 === 0);
    }
    if (i === 4) finial(level.group([0, 1.6 + span * 0.408, 0], 0, 1.38));
    height += 2.19 * scale;
  }
}
