import type { Vec3 } from "@crystal/geometry";
import { add, type Pigment, polar, Shape, tint } from "../flora/shape.ts";
import type { Species } from "./fringe.ts";

type Level = 0 | 1 | 2;
const turn = 2.399963,
  { cos, sin, PI } = Math;
const reed: Pigment = [0.103, 0.207, 0.042, 2],
  gold: Pigment = [0.49, 0.307, 0.112, 3];
const stems: Pigment = [0.193, 0.243, 0.046, 1],
  rust: Pigment = [0.214, 0.079, 0.039, 1];
const seed: Pigment = [0.668, 0.492, 0.259, 4],
  cotton: Pigment = [0.818, 0.724, 0.534, 4];
const sedge: Pigment = [0.148, 0.248, 0.08, 2],
  grass: Pigment = [0.183, 0.231, 0.048, 2];
const red: Pigment = [0.27, 0.044, 0.031, 2],
  coral: Pigment = [0.49, 0.118, 0.051, 3];
const shrub: Pigment = [0.077, 0.142, 0.056, 2],
  lilac: Pigment = [0.536, 0.157, 0.272, 4];

function anchor(i: number, n: number) {
  const r = 0.371 * Math.sqrt((i + 0.4) / n) * (1.12 + 0.171 * sin(i * 4.91));
  return polar(r, i * turn + 0.31 * sin(5 * i), 0);
}
function plume(sh: Shape, p: Vec3, q: Vec3, a: number, paint: Pigment) {
  sh.sheet(p, q, polar(0.002, a, 0), stems);
  for (let i = 0; i < 11; i++) {
    const t = i / 12;
    const base = add(p, add(q, p, -1), t);
    const arm = a + i * turn;
    const tip = add(base, polar(0.031 * (1 - 0.742 * t), arm, 0.054 + 0.017 * cos(i * 4)));
    sh.spear(base, tip, polar(0.0044, arm + PI / 2, 0.002), tint(paint, 1.05 - 0.41 * t));
  }
}

function cattail(sh: Shape, p: Vec3, a: number) {
  const color: Pigment = [0.143, 0.048, 0.021, 5];
  const axis = (t: number) => add(p, polar(0.013 * t, a, 0.146 * t));
  const radii = [0.002, 0.0057, 0.0068, 0.0065, 0.0058, 0.0014];
  sh.trunk(
    [0, 0.036, 0.157, 0.74, 0.965, 1].map((t, i) => [axis(t), radii[i]]),
    7,
    color,
  );
  sh.stem(axis(1), axis(1.19), 0.0012, 0.0004, seed, 4);
}

function drape(
  sh: Shape,
  p: Vec3,
  a: number,
  len: number,
  h: number,
  leaf: Pigment,
  grass = false,
) {
  let prev = 0;
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const theta = a + 0.131 * t;
    const point = add(
      p,
      polar(len * (grass ? t * t : t), theta, h * t + t * (1 - t) * (grass ? 0.51 : 0.348)),
    );
    const width = [0.003, 0.0074, 0.0052, 0][i];
    const side = polar(width, theta + PI / 2, width * 0.326);
    const n = polar(-(h + 0.348 * (1 - 2 * t)), theta, 0.174);
    const left = sh.vertex(add(point, side, -1), n, i === 3 ? 0.5 : 0, t, leaf, 0.39 + 0.79 * t);
    if (i === 3) {
      sh.tri(prev, prev + 1, left);
      return;
    }
    sh.vertex(add(point, side), n, 1, t, leaf, 0.571 + 0.587 * t);
    if (i) sh.quad(prev, prev + 1, left, left + 1);
    prev = left;
  }
}

function phragmites(sh: Shape, lod: Level) {
  for (let j = 0; j < 8; j++) {
    const root = anchor(j, 8);
    for (let i = 0; i < [4, 3, 1][lod]; i++) {
      const a = j * turn + i * 3.19;
      const h = 0.76 + 0.27 * sin(7.18 * j + i * 19.7) - i * 0.049;
      const foot = add(root, polar(0.033 * i, a, -0.223));
      const high = add(foot, polar(0.066 + 0.038 * cos(a), a, h + 0.217));
      const top = add(high, polar(0.034, a, 0.169));
      const plush = i === 0 || sin(i * 7.1 + j) > 0.491;
      const side = polar(lod === 0 ? 0.004 : lod === 1 ? 0.013 : 0.036, a + PI / 2, 0);
      if (!lod) sh.stem(foot, high, 0.0034, 0.0019, stems, 4);
      else sh.sheet(foot, high, side, stems);
      if (plush && lod === 0 && j % 4 !== 0) plume(sh, high, top, a, seed);
      else if (plush && lod === 0) cattail(sh, high, a);
      else if (plush)
        sh.spear(high, top, polar(lod === 2 ? 0.029 : 0.021, a, 0), j % 4 ? seed : rust);
      for (let k = 0; k < [8, 5, 3][lod]; k++) {
        const t = 0.107 + 0.697 * (k / [8, 5, 3][lod]);
        const arm = a + k * 2.94 + 0.33 * cos(j + k);
        const base = add(foot, add(high, foot, -1), t);
        const r = 0.171 * (1 - 0.58 * t) + 0.014 * sin(7 * k);
        const tip = add(base, polar(r, arm, 0.069 + 0.21 * t + 0.065 * cos(2 * k)));
        const leaf = tint(!k || sin(j * 8 + i + k * 4) > 0.936 ? gold : reed, 0.74 + 0.376 * t);
        const half = polar([0.0094, 0.027, 0.074][lod], arm + PI / 2, 0.007);
        if (!lod) drape(sh, base, arm, r, tip[1] - base[1], leaf);
        else sh.spear(base, tip, half, leaf);
      }
    }
  }
}

function blades(sh: Shape, lod: Level, wet: boolean) {
  const n = lod === 2 ? 20 : wet ? 23 : 25;
  for (let i = 0; i < n; i++) {
    const root = anchor(i, n),
      a = turn * i;
    const count = [19, 12, 2][lod];
    const foot = add(root, [0, -0.28, 0]);
    const h = 0.87 + 0.17 * sin(7.47 * i);
    for (let k = 0; k < count; k++) {
      const arm = a + turn * k;
      const length = h * (0.837 + 0.211 * sin(k * 18.3 + a));
      const r = 0.082 + 0.089 * (0.51 + 0.49 * sin(k + i * 11.58));
      const b = add(root, polar(r, arm, length - 0.178));
      const half = polar([0.007, 0.0147, 0.062][lod], arm + PI / 2, 0.009);
      const leaf = tint(k % 7 === 5 ? gold : wet ? sedge : grass, 0.771 + 0.418 * cos(k * 2.1 + i));
      if (!lod) drape(sh, foot, arm, r, b[1] - foot[1], leaf, true);
      else sh.spear(foot, b, half, leaf);
    }
    if ((lod === 2 && i % 5) || (!wet && i % 3)) continue;
    const side = polar(lod === 0 ? 0.002 : 0.008, a + PI / 2, 0);
    const head = add(root, polar(0.046, a, h - 0.037));
    sh.spear(foot, head, side, stems);
    const top = add(head, polar(0.023, a, 0.12));
    if (!lod) plume(sh, head, top, a, wet ? cotton : seed);
    else sh.spear(head, top, polar(0.014, a, 0), wet ? cotton : seed);
  }
}

function succulent(sh: Shape, lod: Level) {
  for (let i = 0; i < 15; i++) {
    const pos = anchor(i, 15);
    const root = add(pos, [0, -0.273, 0]);
    const a = i * turn;
    for (let j = 0; j < [9, 4, 1][lod]; j++) {
      const b = a + j * turn;
      const h = 0.549 + 0.291 * sin(i * 9 + j * 2.98);
      const stem = add(pos, polar(0.049, b, 0.495 * h));
      const head = add(pos, polar(0.097, b, h));
      const half = polar([0.012, 0.028, 0.089][lod], b + PI / 2, 0.006);
      const pigment = tint(i % 5 ? red : grass, 0.91 + 0.41 * sin(j + a));
      sh.blade(root, head, stem, half, pigment, 0.47);
      for (let k = 0; k < [5, 2, 0][lod]; k++) {
        const arm = b + turn * k;
        const foot = add(stem, add(head, stem, -1), k * 0.181);
        const to = add(foot, polar(0.052, arm, 0.166));
        const color = k === 3 && i % 3 === 1 ? cotton : i % 5 ? coral : gold;
        sh.spear(foot, to, polar([0.009, 0.017, 0.039][lod], arm + PI / 2, 0), color);
      }
    }
  }
}

function spray(sh: Shape, base: Vec3, b: number, flower: boolean) {
  const head = add(base, polar(0.143, b, 0.174));
  sh.stem(base, head, 0.0039, 0.001, stems, 3);
  for (let i = 0; i < 6; i++) {
    const p = add(base, add(head, base, -1), i * 0.154);
    const angle = b + i * turn;
    const length = flower ? 0.039 : 0.084;
    const mid = add(p, polar(length * 0.63, angle, 0.064));
    const tip = add(p, polar(length, angle, 0.047 + 0.03 * sin(i + b)));
    const color = tint(flower ? lilac : shrub, 0.931 + 0.273 * cos(i * 3.37 + b));
    sh.blade(p, tip, mid, polar(0.014, angle + PI / 2, 0.004), color, 0.149);
  }
}

function brush(sh: Shape, lod: Level) {
  const root: Vec3 = [0, -0.21, 0];
  for (let j = 0; j < 11; j++) {
    const a = j * turn;
    const h = 1.009 - 0.037 * j + 0.129 * cos(j * 17.7);
    const span = 0.128 + 0.029 * j;
    const stem = add(root, polar(span, a, h + 0.211));
    const axis = add(stem, root, -1);
    if (!lod) sh.stem(root, stem, 0.014, 0.004, rust, 5);
    else sh.spear(root, stem, polar(lod === 2 ? 0.039 : 0.014, a + PI / 2, 0), rust);
    if (lod === 2) {
      sh.blade(
        add(root, axis, 0.163),
        add(stem, [0, 0.117, 0]),
        add(root, axis, 0.671),
        polar(0.188, a + PI / 2, 0.071),
        shrub,
        0.41,
      );
      continue;
    }
    for (let k = 0; k < 9; k++) {
      const f = 0.328 + (0.643 * k) / 8;
      const b = a + k * turn;
      const base = add(root, axis, f);
      const bloom = (k === 8 || k === 6) && j % 3 === 1;
      if (!lod) spray(sh, base, b, bloom);
      else {
        const end = add(base, polar(0.197, b, 0.228));
        const mid = add(base, polar(0.122, b, 0.151));
        sh.blade(base, end, mid, polar(0.061, b + PI / 2, 0.009), bloom ? lilac : shrub, 0.229);
      }
    }
  }
}

export function clump(kind: Species, lod: Level) {
  const sh = new Shape();
  if (kind === "reed") phragmites(sh, lod);
  else if (kind === "glasswort") succulent(sh, lod);
  else if (kind === "scrub") brush(sh, lod);
  else blades(sh, lod, kind === "sedge");
  return sh.finish();
}
