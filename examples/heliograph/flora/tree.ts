import type { Vec3 } from "@crystal/geometry";
import { random, tau } from "./habitat.ts";
import { add, type Level, type Pigment, polar, type Shape, tint } from "./shape.ts";

const bark: Pigment = [0.183, 0.093, 0.046, 1],
  sunbleached: Pigment = [0.352, 0.22, 0.118, 1];
const needle: Pigment = [0.048, 0.094, 0.052, 5],
  leaves: Pigment = [0.106, 0.173, 0.036, 5];
type Rng = () => number;

function cluster(
  f: Shape,
  c: Vec3,
  spread: number,
  h: number,
  paint: Pigment,
  n: number,
  rng: Rng,
) {
  paint = [paint[0], paint[1], paint[2], 9];
  const cap = f.vertex(add(c, [0, h, 0]), [0, 1, 0], 0.5, 1, paint, 1.21);
  const floor = f.vertex(add(c, [0, -h * 0.93, 0]), [0, -1, 0], 0.5, 0, paint, 0.34);
  const turn = rng() * tau;
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n + turn;
    const point = add(c, polar(spread * (0.72 + 0.53 * rng()), a, h * (rng() - 0.59)));
    const j = f.vertex(point, polar(0.84, a, 0.4), i % 2, 0.54, paint, 0.67 + 0.47 * rng());
    const next = i === n - 1 ? cap + 2 : j + 1;
    f.tri(cap, j, next);
    f.tri(floor, j, next);
  }
}

function tuft(f: Shape, c: Vec3, a: number, level: Level, rng: Rng, dry: boolean) {
  const base = dry ? needle : leaves;
  const w = (dry ? 0.183 : 0.297) * (0.79 + 0.46 * rng());
  const h = w * (dry ? 0.931 : 0.392);
  const tone = tint(base, 0.64 + 0.32 * rng());
  cluster(f, c, w * 0.79, h * 0.76, tone, level ? 6 : 9, rng);
  const count = level ? 12 : 61;
  for (let i = 0; i < count; i++) {
    const u = i * 2.399 + a,
      offset = 0.42 + rng() * 0.69;
    const phi = rng() * 2 - 1,
      lateral = Math.sqrt(1 - phi * phi);
    const anchor = add(c, polar(w * offset * lateral, u, h * (phi - 0.12)));
    const r = (level ? 0.124 : 0.069) * (0.72 + 0.51 * rng());
    const direction = polar(r * 0.86, u, r * (dry ? 1.7 : 0.83) * (0.41 + 0.86 * rng()));
    const spray = tint(base, 0.739 + 0.72 * rng() + 0.176 * phi);
    const side = polar(r * (dry ? 0.74 : 1.02), u + 1.57, 0.023 * phi);
    const tip = add(anchor, direction, 0.918);
    const start = add(anchor, direction, -0.734);
    f.sheet(start, tip, side, spray);
    if (!level) {
      const leaf = tint(spray, 1.32);
      f.sheet(
        add(anchor, direction, -0.36),
        add(tip, polar(r * 0.6, u + 0.97, 0.004)),
        polar(r * 0.63, u - 0.5, 0.027),
        leaf,
      );
      if (i % 6 === 1) f.spear(c, anchor, polar(0.012, u + 1.57, 0.011), bark);
    }
  }
}

function plume(
  f: Shape,
  center: Vec3,
  width: number,
  height: number,
  level: Level,
  rng: Rng,
  leaf: Pigment,
) {
  const count = level === 2 ? 8 : 4;
  const kernel: Pigment = [leaf[0], leaf[1], leaf[2], 8];
  const turn = rng() * tau;
  for (let i = 0; i < count; i++) {
    const a = (i * tau) / count + turn;
    const size = 0.74 + rng() * 0.37;
    const root = add(center, polar(width * 0.27, a, -height * (i % 3 ? 0.57 : 0.93)));
    const summit = add(center, polar(-width * 0.41, a, height * (i % 3 ? 1.36 : 0.6)));
    const span = polar(width * size, a + 1.57, 0.23 * height * Math.sin(a));
    f.sheet(root, summit, span, tint(kernel, 0.73 + 0.52 * rng()));
  }
  if (level === 2) cluster(f, center, width * 0.59, height * 0.65, leaf, 4, rng);
}
function far(f: Shape, level: Level, dry: boolean, old: boolean) {
  const rng = random(dry ? 721 : 131);
  const n = level === 3 ? 4 : 5;
  const base: Vec3 = [0, -0.145, 0];
  const elbow: Vec3 = [0.067, 0.374, 0.044];
  f.stem(base, elbow, 0.084, 0.032, bark, 3);
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n;
    const point = polar(dry ? 0.229 : old ? 0.541 : 0.437, a, (dry ? 0.59 : 0.746) + 0.08 * rng());
    const tip = old ? add(point, dry ? [-0.151, -0.088, 0.037] : [0.04, -0.065, 0]) : point;
    if (level === 2) f.stem(elbow, tip, 0.034, 0.021, bark, 3);
    else f.spear(elbow, tip, polar(0.063, a + 1.57, 0), bark);
    plume(f, tip, dry ? 0.387 : 0.493, dry ? 0.35 : 0.216, level, rng, dry ? needle : leaves);
  }
  if (dry) cluster(f, old ? [-0.151, 0.781, 0.037] : [0, 0.888, 0], 0.177, 0.214, needle, 5, rng);
  if (dry && old) {
    const fork: Vec3 = [0.327, 0.803, 0.103];
    const top: Vec3 = [0.491, 1.114, 0.171];
    f.spear(elbow, fork, [0.047, -0.017, 0.022], sunbleached);
    f.spear(fork, top, [0.034, 0.003, 0.027], sunbleached);
    f.spear(fork, [0.231, 0.983, 0.162], [0.021, 0.003, 0.032], sunbleached);
  }
}

function snag(f: Shape, origin: Vec3, level: Level) {
  const wood: Pigment = [0.372, 0.211, 0.089, 1];
  const joint: Vec3 = [0.242, 0.568, 0.147];
  const elbow: Vec3 = [0.327, 0.803, 0.103];
  const tip: Vec3 = [0.491, 1.114, 0.171];
  f.trunk(
    [
      [origin, 0.059],
      [joint, 0.045],
      [elbow, 0.019],
      [tip, 0.002],
    ],
    level ? 5 : 9,
    wood,
  );
  for (let i = 0; i < 6; i++) {
    const a = i * 2.399;
    const start = i < 3 ? joint : elbow;
    const b = add(start, polar(0.153, a, 0.046 + i * 0.013));
    const c = add(b, polar(0.112, a + 0.23, 0.066));
    f.stem(start, b, 0.018, 0.009, wood, level ? 3 : 5);
    if (!level) {
      f.stem(b, c, 0.009, 0.003, wood, 4);
      for (let j = 0; j < 3; j++) {
        const end = add(c, polar(0.067, a + j * 0.611, 0.028 + 0.024 * j));
        f.spear(c, end, polar(0.006, a + 1.57, 0.002), wood);
      }
    }
  }
}

export function tree(f: Shape, level: Level, dry: boolean, old: boolean) {
  if (level > 1) return far(f, level, dry, old);
  const rng = random(old ? (dry ? 43109 : 30171) : dry ? 8914 : 718);
  const foot: Vec3 = [0, -0.171, 0];
  const knee: Vec3 = [-0.084, 0.128, 0.031];
  const base: Vec3 = old ? [0.146, 0.281, 0.12] : [0.031, 0.327, 0.078];
  f.trunk(
    [
      [foot, 0.146],
      [[-0.018, -0.01, 0.003], 0.106],
      [[-0.047, 0.061, 0.019], 0.083],
      [knee, 0.071],
      [[-0.071, 0.182, 0.06], 0.074],
      [[-0.023, 0.251, 0.069], 0.068],
      [base, 0.058],
    ],
    level ? 6 : 16,
    bark,
  );
  if (!level) {
    for (let i = 0; i < 9; i++) {
      const a = (tau * i) / 9;
      const b = add([-0.04, 0, 0.012], polar(0.087 + rng() * 0.04, a, 0.017));
      const end = polar(0.138 + rng() * 0.104, a + 0.16, -0.19);
      f.trunk(
        [
          [end, 0.011],
          [b, 0.037],
          [add(knee, polar(0.032, a, -0.011)), 0.026],
        ],
        6,
        bark,
      );
    }
  }
  if (old && dry) snag(f, base, level);
  const count = old ? (dry ? 5 : 9) : 7;
  const arms = random(old ? (dry ? 3729 : 8291) : dry ? 7752 : 1528);
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + (dry ? 0.93 : 0.06);
    const r = (dry ? 0.37 : 0.627) * (0.58 + 0.54 * arms()) * (old ? 1.21 : 1.0);
    const h = (dry ? 0.45 : 0.675) + arms() * (old ? 0.058 : 0.196);
    const joint = polar(r * 0.57, a + 0.28, h * 0.766);
    const origin = i === 6 ? knee : base;
    const wood = i === 6 ? sunbleached : bark;
    if (!level) {
      const knot = add(origin, polar(r * 0.22, a + 0.61, 0.081));
      f.stem(origin, knot, 0.054, 0.035, wood, 7);
      f.stem(knot, joint, 0.037, 0.019, wood, 6);
    } else f.stem(origin, joint, 0.043, 0.031, wood, 4);
    for (let j = 0; j < 2; j++) {
      const tilt = old && dry ? -0.117 : 0;
      const tip = add(
        polar(
          i === 0 && dry ? 0.09 : r,
          a - 0.42 * j,
          h + 0.092 * j + (dry && i === 0 ? 0.284 : 0),
        ),
        [tilt, 0, 0],
      );
      f.stem(joint, tip, 0.023, 0.011, wood, level ? 4 : 6);
      const spur = add(joint, polar(0.16, a + 0.73, 0.125));
      if (!level) {
        f.stem(joint, spur, 0.017, 0.005, wood, 4);
        const s = add(spur, polar(0.166, a - 0.23, 0.047));
        f.stem(spur, s, 0.008, 0.004, sunbleached, 4);
        for (let k = 0; k < 3; k++)
          f.spear(
            s,
            add(s, polar(0.054, a + k * 0.58, 0.037 + k * 0.042)),
            polar(0.006, a + 1.57, 0.002),
            wood,
          );
      }
      if (i === count - 1 && j === 1) continue;
      tuft(f, tip, a, level, rng, dry);
    }
  }
}
