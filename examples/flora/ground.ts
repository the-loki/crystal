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
  up,
  zero,
} from "./mesh.ts";

export function grass(m: Model) {
  const rng = random(m.seed);
  const count = m.count(62, 17, 6);
  if (m.mapped) {
    for (let j = 0; j < m.count(6, 7, 4); j++) {
      const a = j * gold + 1.58;
      const from = polar(a, rng(0, 0.47), -0.046);
      spray(
        m,
        from,
        add(from, polar(a, rng(0.22, 0.71), rng(0.68, 1.06))),
        polar(a + 1.4, m.count(0.45, 0.58, 0.78)),
        polar(a, 0.64, 0.78),
        scale([0.164, 0.224, 0.049], rng(0.65, 1.28)),
        tile.grass,
        0.97,
        0.08,
      );
    }
    if (m.level !== 0) return;
  }
  for (let i = 0; i < count; i++) {
    const a = rng(0, turn);
    const h = rng(0.42, 1);
    const p = polar(rng(0, turn), rng(0, 0.68), -0.03);
    const bent = rng(0.08, 0.72);
    const side = polar(a + 1.57 + rng(-0.5, 0.5), rng(0.008, 0.022) * m.count(1, 1.8, 3.2));
    const tint = scale(i % 6 === 0 ? [0.32, 0.223, 0.062] : [0.124, 0.17, 0.038], rng(0.65, 1.42));
    m.strip(tile.solid, tint, m.count(3, 2, 1), (t) => ({
      p: add(p, polar(a, bent * t * t, t * h)),
      side: scale(side, 1 - 0.92 * t),
      n: polar(a, 0.75, 0.35 + t * 0.45),
      ao: 0.25 + t * 0.75,
      light: 0.4 + t * 0.78,
    }));
  }
}

export function ivy(m: Model) {
  const count = m.count(5, 4, 3);
  const rng = random(m.seed);
  for (let j = 0; j < count; j++) {
    const depth = j === 0 ? 1 : rng(0.42, 0.91);
    const spread = rng(-0.18, 0.18);
    const offset = rng(0, turn);
    const steps = Math.round(m.count(24, 13, 6) * depth);
    const curve = (t: number): Vec3 => [
      t * spread + 0.025 * Math.sin(t * 15 + offset),
      -depth * t,
      0.025 * Math.cos(t * 10 + offset),
    ];
    const path = Array.from({ length: steps + 1 }, (_, i) => curve(i / steps));
    stem(
      m,
      path,
      path.map((_, i) => 0.004 - (i / steps) * 0.003),
      m.count(5, 4, 3),
      [0.114, 0.134, 0.038],
    );
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.33) / steps;
      const sgn = k % 2 ? 1 : -1;
      const v = curve(t);
      const a = (sgn < 0 ? 2.41 : 0.73) + rng(-0.59, 0.46);
      const size = rng(0.045, 0.092) * m.count(1, 1.26, 1.65) * (1 - 0.36 * t);
      const tangent = polar(a + 1.57, size * 0.54);
      const end = add(v, polar(a, size * 0.85, -size * 0.78));
      const tint = scale([0.067, 0.212, 0.069], rng(0.72, 1.29) * (0.95 + 0.36 * t));
      spray(m, v, end, tangent, polar(a, 0.65, 0.69), tint, tile.ivy, 0.88, size * 0.11);
    }
  }
}

export function moss(m: Model) {
  const rng = random(m.seed);
  const n = m.count(185, 56, 15);
  for (let i = 0; i < n; i++) {
    const a = i * gold;
    const r = Math.sqrt(i / n);
    const h = (1 - r * 0.44) * rng(0.46, 0.99);
    const base = polar(a, r * 2.57, -0.03);
    const c = scale(i % 9 ? [0.135, 0.21, 0.038] : [0.239, 0.233, 0.058], rng(0.58, 1.35));
    const end = add(base, polar(a, rng(0.02, 0.31), h));
    spray(
      m,
      base,
      end,
      polar(a + 1.58, m.count(0.31, 0.62, 0.98)),
      polar(a, 0.45, 0.9),
      c,
      tile.moss,
      0.85,
      0.066,
    );
  }
}

function flowers(m: Model, base: Vec3, tip: Vec3, rng: ReturnType<typeof random>) {
  const indigo: Vec3 = [0.145, 0.045, 0.292];
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    const color = scale(indigo, rng(0.68, 1.58) * (1 + 0.39 * t));
    const p = blend(base, tip, t);
    const a = i * gold;
    const width = 0.022 - t * 0.01;
    for (const side of [1, -1]) {
      const end = add(p, polar(a, width * side, 0.036));
      spray(m, p, end, polar(a + 1.57, 0.016), polar(a, side, 0.62), color, tile.figLeaf, 1);
    }
  }
}

export function lavender(m: Model) {
  const rng = random(m.seed);
  const count = m.count(46, 17, 8);
  for (let i = 0; i < count; i++) {
    const a = i * gold;
    const r = Math.sqrt(i / count);
    const height = rng(0.69, 1) * (1 - 0.26 * r);
    const tip = polar(a, r * 0.62, height);
    const green: Vec3 = [0.152, 0.202, 0.104];
    if (m.mapped && m.level) {
      const start = polar(a, r * 0.25, -0.016);
      spray(
        m,
        start,
        tip,
        polar(a + 1.54, m.count(0.1, 0.18, 0.34)),
        polar(a, 0.56, 0.84),
        [0.265, 0.27, 0.39],
        tile.lavender,
        0.98,
        -0.045,
      );
      continue;
    }
    const base = blend(zero, tip, 0.81);
    const mid = add(blend(base, zero, 0.4), up, 0.07);
    stem(m, [zero, mid, tip], [0.005, 0.003, 0.002], m.count(5, 3, 3), green);
    const width = m.count(0.021, 0.038, 0.055);
    for (let k = 0; k < m.count(6, 4, 2); k++) {
      const sign = k % 2 ? 1 : -1;
      const origin = blend(zero, mid, k / 7);
      const end = add(origin, polar(a + sign * 0.88, 0.14, rng(0.07, 0.19)));
      spray(m, origin, end, polar(a + 1.67, width), polar(a, 0.7, 0.5), green, tile.leaf);
    }
    if (!m.level) flowers(m, base, tip, rng);
    else
      stem(
        m,
        [base, blend(base, tip, 0.61), tip],
        [width * 0.71, width, 0.011],
        4,
        [0.264, 0.108, 0.396],
      );
  }
}
