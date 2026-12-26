import type { Vec3 } from "@crystal/renderer";
import {
  add,
  blend,
  gold,
  type Model,
  polar,
  random,
  scale,
  stem,
  tile,
  turn,
  unit,
  up,
} from "./mesh.ts";

type Fan = {
  angle: number;
  length: number;
  color: Vec3;
  palm: boolean;
  curve(t: number): Vec3;
};

function frond(m: Model, fan: Fan) {
  const { angle: a, color, length: l, curve, palm } = fan;
  const side = polar(a + Math.PI / 2);
  const feather = (t: number) => Math.sin(Math.PI * t) ** 0.62 * (0.19 - 0.065 * t) * l;
  if (m.level && m.mapped) {
    m.strip(palm ? tile.palm : tile.fern, color, m.count(8, 5, 3), (t) => ({
      p: curve(t),
      side: scale(side, l * 0.179),
      n: polar(a, t - 0.15, 0.75),
      ao: 0.59 + 0.4 * t,
      light: 0.74 + 0.42 * t,
    }));
    return;
  }
  const steps = m.count(9, 5, 3);
  const path = Array.from({ length: steps + 1 }, (_, i) => curve(i / steps));
  const vein = scale(color, 1.45);
  stem(
    m,
    path,
    path.map((_, i) => l * (0.008 - (i / steps) * 0.007)),
    m.level ? 3 : 5,
    vein,
  );
  // Fold each near palm leaflet along its spine. Two segments keep the
  // triangle count below that of the former flat, finer ribbons.
  const crease = palm && !m.level ? 0.88 : 0;
  const count = palm ? m.count(25, 13, 6) : m.count(18, 9, 5);
  const section = m.count(palm ? 2 : 3, 2, 1);
  const width = l * (palm ? m.count(0.0156, 0.015, 0.024) : 0.026 * m.count(1, 1.61, 2.6));
  const rng = random(Math.floor(m.seed + a * 1e5));
  for (const sign of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const t = 0.084 + (0.89 * (i + rng(0, 0.93))) / count;
      const base = curve(t);
      const tip = add(
        curve(Math.min(0.999, t + rng(0.108, 0.16))),
        side,
        feather(t) * sign * rng(0.84, 1.11),
      );
      const normal = unit(polar(a + sign * 0.75, 0.67 * t, 0.75));
      const tint = scale(color, rng(0.78, 1.25) * (0.9 + 0.16 * t));
      const flex = rng(0.72, 1.19);
      m.strip(
        palm ? tile.solid : tile.leaf,
        tint,
        section,
        (u) => {
          const sag =
            (palm ? 0.087 : 0.037) * u * u + (palm ? 0.026 : 0.04) * Math.sin(u * Math.PI);
          const p = add(blend(base, tip, u), up, -sag * l * flex);
          const blade = palm ? 1 - u ** 1.6 * 0.69 : 0.76 + 0.19 * Math.sin(u * 3.14);
          return {
            p,
            side: polar(a - sign * 0.29, width * blade, width * 0.25 * sign),
            n: add(normal, side, 0.35 * u * sign),
            ao: 0.63 + 0.35 * u,
            light: 0.84 + 0.24 * u,
          };
        },
        crease,
      );
    }
  }
}

export function fern(m: Model) {
  const rng = random(m.seed);
  const count = m.count(13, 10, 7);
  for (let i = 0; i < count; i++) {
    const a = i * gold + rng(-0.17, 0.17);
    const spread = Math.sqrt(i / count);
    const length = rng(0.79, 1.06);
    const h = length * (1 - 0.73 * spread);
    const reach = length * (0.21 + 0.94 * spread);
    const curve = (t: number) =>
      polar(a, reach * t * (0.72 + t * 0.28), h * t + length * 0.23 * Math.sin(t * 3.14));
    frond(m, {
      angle: a,
      curve,
      color: scale([0.136, 0.285, 0.039], rng(0.79, 1.32)),
      length,
      palm: false,
    });
  }
}

export function palm(m: Model) {
  const rng = random(m.seed);
  const a = rng(0, turn);
  const radius = 0.016;
  const bark: Vec3 = [0.26, 0.163, 0.079];
  const spine = (t: number) => polar(a, 0.081 * t * t, 0.763 * t - 0.007);
  const height = m.count(40, 12, 6);
  const path = Array.from({ length: height + 1 }, (_, i) => spine(i / height));
  stem(
    m,
    path,
    path.map((_, i) => radius * (0.8 + 0.6 * Math.exp(-i * 0.42) + 0.055 * Math.sin(i * 2.65))),
    m.count(17, 8, 4),
    bark,
    0.095,
  );
  const top = spine(1);
  if (!m.level) {
    for (let i = 0; i < 19; i++) {
      const base = spine(0.965 - i * 0.003);
      const angle = i * gold;
      const tip = add(base, polar(angle, 0.041 + rng(0.005, 0.016), rng(-0.054, 0.018)));
      stem(
        m,
        [base, add(blend(base, tip, 0.68), up, 0.014), tip],
        [0.009, 0.013, 0.002],
        5,
        scale(bark, rng(0.75, 1.28)),
      );
    }
  }
  const count = m.count(25, 23, 15);
  for (let i = 0; i < count; i++) {
    const angle = i * gold + rng(-0.33, 0.34);
    const u = i / count;
    const dry = u > 0.84;
    const droop = rng(0.19, 0.31) * u;
    const h = 0.254 - 0.485 * u;
    const reach = rng(0.27, 0.37) * (0.52 + 0.54 * Math.sin(u * Math.PI));
    const length = Math.hypot(h, reach);
    const start = add(top, up, -u * 0.025);
    const curve = (t: number) =>
      add(start, polar(angle, reach * t, h * t + (droop * 0.25 + 0.075) * Math.sin(t * Math.PI)));
    const color = scale(
      dry ? [0.32, 0.191, 0.047] : [0.092, 0.168, 0.045],
      rng(0.85, 1.24) * (1.1 - 0.41 * u),
    );
    frond(m, { angle, length, curve, color, palm: true });
  }
}
