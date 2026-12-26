import type { Vec3 } from "@crystal/renderer";
import {
  add,
  blend,
  gold,
  type Model,
  polar,
  random,
  scale,
  spray,
  stem,
  tile,
  turn,
  unit,
  up,
  zero,
} from "./mesh.ts";

type Rng = ReturnType<typeof random>;

function canopy(m: Model, at: Vec3, size: number, kind: number, tint: Vec3, rng: Rng) {
  const isPine = kind === tile.pine;
  const count = m.count(46, 16, 6);
  const height = isPine ? 0.65 : 0.83;
  const start = rng(0, turn);
  for (let j = 0; j < count; j++) {
    const a = start + j * gold + rng(-0.26, 0.26);
    const z = rng(-0.55, 1);
    const radius = size * rng(0.83, 1.27);
    const n = polar(a, Math.sqrt(1 - z * z), z);
    const direction = polar(a, Math.hypot(n[0], n[2]), height * z);
    const p = add(at, direction, radius);
    const base = add(add(at, direction, radius * rng(-0.16, 0.29)), up, -radius * rng(0.15, 0.45));
    const side = polar(
      a + 1.54 + rng(-0.52, 0.52),
      radius * m.count(0.435, 0.71, 0.97),
      radius * rng(-0.196, 0.196),
    );
    const color = scale(tint, rng(0.74, 1.26) * (z * 0.29 + 1));
    const normal = unit(add(n, up, 0.46));
    spray(m, base, p, side, normal, color, kind, 0.81 + z * 0.18, m.level ? 0 : radius * 0.095);
    if (!m.level && j % 3 === 0) {
      const tip = add(p, polar(a + 0.72, radius * 0.29, radius * rng(-0.18, 0.19)));
      const fork = blend(p, base, 0.49);
      spray(
        m,
        fork,
        tip,
        scale(side, 0.56),
        normal,
        color,
        isPine ? tile.sprig : tile.cluster,
        0.95,
      );
      if (j % 9 === 0 && kind !== tile.shrub) {
        const r = radius * (isPine ? 0.012 : 0.019);
        stem(m, [at, base, fork, tip], [r * 2, r * 1.56, r, 0.00024], 4, [0.117, 0.069, 0.037]);
      }
    }
  }
}

function crown(
  m: Model,
  banyan: boolean,
  origin: Vec3,
  angle: number,
  radius: number,
  seed: number,
  bark: Vec3,
) {
  const rng = random(seed);
  const size = banyan ? 0.203 : 0.157;
  const height = (banyan ? 0.746 : 0.867) - radius * (banyan ? 0.24 : 0.31) + rng(-0.042, 0.045);
  const end = add(origin, polar(angle, radius, height - origin[1]));
  const bend = polar(angle + 1.57, rng(-0.064, 0.061), banyan ? 0.046 : -0.047);
  const elbow = add(blend(origin, end, 0.43), bend);
  const wrist = add(blend(elbow, end, 0.56), up, -0.028);
  const thickness = (banyan ? 0.036 : 0.0125) * rng(0.77, 1.08);
  if (m.level < 2)
    stem(
      m,
      [origin, elbow, wrist, end],
      [thickness, thickness * 0.75, thickness * 0.45, 0.0018],
      m.count(9, 5, 3),
      bark,
      0.08,
    );
  else stem(m, [origin, wrist, end], [thickness, thickness * 0.66, 0.003], 3, bark);
  if (banyan && m.level < 2) roots(m, elbow, wrist, bark, random(seed + 73));
  const tint: Vec3 = banyan ? [0.103, 0.206, 0.055] : [0.086, 0.154, 0.046];
  const lobes = m.count(3, 2, 1);
  for (let j = 0; j < lobes; j++) {
    const t = angle + gold * j + rng(-0.45, 0.4);
    const point = add(
      end,
      polar(t, j === 0 ? 0.01 : rng(0.078, 0.14), j === 0 ? 0 : rng(-0.058, 0.075)),
    );
    if (j !== 0)
      stem(
        m,
        [wrist, blend(point, wrist, 0.47), point],
        [thickness * 0.44, thickness * 0.28, 0.002],
        m.count(5, 3, 3),
        bark,
      );
    canopy(
      m,
      point,
      size * rng(0.85, 1.11) * m.count(1, 1.08, 1.34),
      banyan ? tile.fig : tile.pine,
      tint,
      random(seed + j * 13 + 27),
    );
  }
}

function roots(m: Model, elbow: Vec3, wrist: Vec3, bark: Vec3, rng: Rng) {
  const p = blend(elbow, wrist, rng(0.25, 0.96));
  const end = add(p, polar(rng(0, turn), rng(0.015, 0.052), -p[1] - 0.018));
  const w = rng(0.005, 0.014);
  const twist = polar(rng(0, turn), rng(0.002, 0.022));
  const path = [
    p,
    add(blend(p, end, 0.22), twist),
    add(blend(p, end, 0.65), twist, -1),
    blend(p, end, 0.9),
    end,
  ];
  if (rng() < 0.54) {
    stem(m, path, [w * 2.3, w, w * 0.8, w * 1.15, w * 1.94], m.count(9, 5, 3), bark, 0.17);
    if (!m.level) {
      for (let vine = 0; vine < 3; vine++) {
        const path2 = Array.from({ length: 16 }, (_, k) => {
          const t = k / 15;
          const angle = vine * 2.09 + t * (vine + 1) * 4.1;
          return add(blend(p, end, t), polar(angle, w * (0.4 + Math.sin(t * 3.14) * 1.37)));
        });
        stem(
          m,
          path2,
          path2.map((_, j) => w * (0.43 - 0.012 * j)),
          4,
          scale(bark, 0.85),
        );
      }
    }
  }
  if (m.level) return;
  for (let j = 0; j < 10; j++) {
    const top = blend(elbow, wrist, rng(0.1, 0.96));
    const base = add(top, polar(rng(0, turn), rng(0.002, 0.027), -top[1] * rng(0.12, 0.98)));
    const radius = rng(0.0005, 0.0038);
    stem(
      m,
      [top, add(blend(top, base, 0.47), polar(j, 0.006)), base],
      [radius * 2, radius, radius * 0.36],
      4,
      bark,
    );
  }
}

function basal(m: Model, bark: Vec3, banyan: boolean, path: Vec3[], rng: Rng) {
  const girth = banyan ? 0.087 : 0.026;
  stem(
    m,
    path,
    [girth * 1.56, girth * 1.1, girth * 0.91, girth * 0.78, girth * 0.49, girth * 0.17],
    m.count(26, 12, 6),
    bark,
    banyan ? 0.27 : 0.12,
  );
  if (m.level === 2) return;
  for (let i = 0; i < m.count(12, 6, 0); i++) {
    const a = i * gold + rng(-0.22, 0.22);
    const offset = girth * rng(0.66, 1.13);
    const top = banyan ? path[3] : path[1];
    const tip = polar(a, offset * rng(2.4, 4.4), -0.012);
    const side = add(path[1], polar(a, offset, 0.009));
    const r = girth * rng(0.18, 0.38);
    stem(
      m,
      [top, side, blend(side, tip, 0.44), tip],
      [r * 0.4, r * 1.12, r * 0.68, 0.002],
      m.count(8, 4, 3),
      bark,
      0.2,
    );
    if (banyan) {
      if (!m.level) {
        const bend = add(blend(side, tip, 0.7), polar(a + 1.53, girth * 0.24, -0.016));
        const fork = add(tip, polar(a + 0.84, girth * 0.86, 0.004));
        stem(m, [side, bend, fork], [r * 0.79, r * 0.63, r * 0.07], 7, scale(bark, 0.7));
        const sway = polar(a + 1.52, girth * rng(-0.27, 0.27));
        const vine = Array.from({ length: 16 }, (_, i) => {
          const t = i / 15;
          const stage = t < 0.45 ? blend(top, side, t / 0.45) : blend(side, tip, (t - 0.45) / 0.55);
          const lifted = Math.max(0, Math.sin(t * 4.75)) * 0.07;
          return add(
            add(add(stage, up, lifted), sway, Math.sin(t * 7.6)),
            polar(a + 0.5 - t * 0.92, girth * (1 - t) * 0.74),
          );
        });
        stem(
          m,
          vine,
          vine.map((_, j) => r * (1 - j / 19) * 0.74),
          6,
          scale(bark, 0.94),
          0.24,
        );
      }
      const start = add(top, polar(a + 0.64, girth * 0.57, 0.12));
      const mid = add(path[2], polar(a + 0.14, girth * 0.9));
      stem(
        m,
        [start, mid, side, polar(a, offset * 1.59, -0.012)],
        [r * 0.88, r * 0.59, r * 0.9, r],
        m.count(8, 4, 3),
        scale(bark, 0.82),
        0.1,
      );
    }
  }
}

export function broad(m: Model, banyan: boolean) {
  const rng = random(m.seed);
  const bark: Vec3 = banyan ? [0.22, 0.165, 0.109] : [0.225, 0.122, 0.064];
  const path: Vec3[] = [
    [0, -0.015, 0],
    [0.005, 0.065, 0.001],
    [-0.008, 0.204, -0.011],
    [0.022, banyan ? 0.321 : 0.405, 0.012],
    [0.018, banyan ? 0.435 : 0.493, 0.028],
    [0.009, banyan ? 0.55 : 0.688, 0.032],
  ];
  basal(m, bark, banyan, path, random(m.seed + 149));
  const branches = banyan ? 12 : 10;
  for (let i = 0; i < branches; i++) {
    const angle = i * gold + rng(-0.24, 0.24);
    const radius = Math.sqrt(i / branches) * (banyan ? 0.527 : 0.425) * rng(0.91, 1.12);
    const origin = path[i < 3 ? 5 : i < 6 ? 4 : 3];
    crown(m, banyan, origin, angle, radius, m.seed + i * 73129, bark);
  }
}

export function cypress(m: Model) {
  const rng = random(m.seed);
  const bark: Vec3 = [0.187, 0.125, 0.072];
  stem(
    m,
    [
      [0, -0.01, 0],
      [0, 0.124, 0],
      [0.002, 0.494, 0.003],
      [0.008, 0.874, 0.002],
    ],
    [0.021, 0.013, 0.008, 0.001],
    m.count(12, 6, 4),
    bark,
    0.18,
  );
  const count = m.count(512, 188, 59);
  for (let i = 0; i < count; i++) {
    const a = i * gold + rng(-0.33, 0.36);
    const t = i / (count - 1);
    const y = 0.133 + t * 0.866;
    const width = Math.sin(Math.PI * (t * 0.75 + 0.25)) ** 0.59 * (0.094 - 0.028 * t);
    const r = width * rng(0.7, 1.11);
    const c = polar(t * 4, 0.009 * t, y);
    const base = add(
      c,
      polar(
        a,
        r * rng(-0.22, 0.47),
        -rng(0.036, 0.146) * m.count(1, 1.35, 1.9) * (0.45 + Math.sin(Math.PI * t) * 0.55),
      ),
    );
    const end = add(c, polar(a, r));
    const color = scale([0.038, 0.089, 0.046], rng(0.82, 1.4) * (0.68 + t * 0.38));
    const side = polar(
      a + 1.48 + rng(-0.75, 0.75),
      (0.006 + width * 0.34) * m.count(1, 1.25, 1.99),
      rng(-0.013, 0.014),
    );
    spray(m, base, end, side, polar(a, 1, 0.45), color, tile.cypress, 0.72 + t * 0.23, 0.008);
  }
}

export function shrub(m: Model) {
  const rng = random(m.seed);
  const n = m.count(13, 8, 4);
  for (let i = 0; i < n; i++) {
    const a = i * gold;
    const r = Math.sqrt(i / n);
    const end = polar(a, r * 0.73, 0.82 - r * 0.46 + rng(-0.075, 0.05));
    if (m.level !== 2)
      stem(
        m,
        [zero, polar(a, r * 0.22, 0.22), end],
        [0.024, 0.014, 0.003],
        4,
        [0.13, 0.089, 0.047],
      );
    canopy(
      m,
      end,
      rng(0.22, 0.36) * m.count(1, 1.23, 1.64),
      tile.shrub,
      [0.098, 0.183, 0.058],
      random(m.seed + i * 7561),
    );
  }
  if (m.level === 2) stem(m, [zero, up], [0.06, 0.004], 3, [0.125, 0.087, 0.042]);
}
