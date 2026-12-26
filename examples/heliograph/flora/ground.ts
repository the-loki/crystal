import type { Vec3 } from "@crystal/geometry";
import { random, tau } from "./habitat.ts";
import { add, type Level, type Pigment, polar, type Shape, tint } from "./shape.ts";

const seed: Pigment = [0.695, 0.421, 0.109, 7],
  bark: Pigment = [0.197, 0.089, 0.022, 1];
const straw: Pigment = [0.472, 0.267, 0.071, 2],
  green: Pigment = [0.045, 0.147, 0.019, 2];
const blue: Pigment = [0.088, 0.236, 0.158, 4],
  stem: Pigment = [0.323, 0.455, 0.112, 7];

export function tussock(f: Shape, level: Level, wet: boolean) {
  const rng = random(wet ? 911 : 716);
  const count = (wet ? [62, 17, 7, 3] : [74, 15, 5, 3])[level];
  for (let i = 0; i < count; i++) {
    const a = tau * (rng() + i * 0.38197),
      r = 0.14 + 0.46 * rng(),
      lean = wet ? 1.241 : 1.47;
    const h = (1.19 - r * 0.79) * (0.72 + 0.39 * rng());
    const root = polar(0.42 * r, a, -0.105);
    const tip = polar(r * lean, a, h * (0.49 + 0.43 * rng()));
    const mid = polar(r * lean * 0.47, a, h * 0.73);
    const half = polar(
      [0.019, 0.057, 0.107, 0.177][level] * (0.57 + 0.78 * rng()),
      a + 1.571,
      0.006,
    );
    const pigment = tint(wet ? green : straw, 0.59 + 0.84 * rng());
    if (i % 5 === 0 && wet && level < 2) {
      f.blade(
        root,
        polar(lean * r * 1.2, a, h * 0.49),
        polar(r * 0.63, a, h * 0.74),
        polar(0.048, a + 1.57, 0.022),
        pigment,
        0.86,
      );
    }
    if (level > 1) f.spear(root, tip, half, pigment, 0.32);
    else f.blade(root, tip, mid, half, pigment, 0.73);
    if (!level && i % 7 === 1) {
      const end = add(tip, polar(0.051, a, 0.25));
      f.stem(tip, end, 0.013, 0.017, wet ? bark : seed, 4);
      for (let j = 0; j < 6; j++)
        f.spear(
          add(tip, [0, 0.035 * j, 0]),
          add(tip, polar(0.049, j, 0.035 * j + 0.084)),
          polar(0.019, j + 1.57, 0),
          seed,
        );
    }
  }
}

function bloom(f: Shape, level: Level) {
  const rng = random(424);
  const base: Vec3 = [0, 0.2, 0];
  f.stem(base, [0.02, 1.98, 0.08], 0.035, 0.016, stem, level ? 4 : 9);
  for (let j = 0; j < (level ? 5 : 12); j++) {
    const a = j * 2.4,
      h = 1.18 + j * (level ? 0.17 : 0.068);
    const tip = polar(0.22 * (2.54 - h), a, h + 0.12);
    const color: Pigment = [0.94, 0.158 + 0.386 * rng(), 0.029, 7];
    f.spear([0, h, 0.05], tip, polar(0.029, a + 1.57, 0), stem);
    if (level) f.spear(tip, add(tip, [0, 0.16, 0]), polar(0.079, a + 1.57, 0), color);
    else
      for (let i = 0; i < 7; i++)
        f.blade(
          tip,
          add(tip, polar(0.079, i, 0.158 * rng() + 0.071)),
          add(tip, polar(0.051, i, 0.068)),
          polar(0.029, i + 1.57, 0),
          color,
        );
  }
}

export function agave(f: Shape, level: Level, flower: boolean) {
  const count = [47, 21, 10, 6][level];
  const rng = random(1291);
  for (let j = 0; j < count; j++) {
    const a = 2.39996 * j,
      spread = j / count;
    const r = (0.86 + 0.22 * rng()) * (0.14 + 0.84 * spread);
    const h = (0.89 + 0.23 * rng()) * (1.09 - spread ** 2 * 0.996);
    const root = polar(0.06, a, -0.085);
    const tip = polar(r, a, h);
    const mid = polar(0.36 * r, a, 0.79 * h);
    const paint = tint(spread > 0.9 ? [0.327, 0.293, 0.083, 4] : blue, 0.53 + rng() * 0.74);
    const side = polar(0.103 + 0.069 * level, a + Math.PI * 0.5, 0.01);
    if (level >= 2) f.spear(root, tip, side, paint, 0.48);
    else if (level === 1) f.blade(root, tip, mid, side, paint, 0.5);
    else {
      const rib = add(mid, polar(0.064, a, -0.042));
      for (const s of [-1, 1]) {
        const edge = add(mid, side, s);
        const n = polar(0.62, a + s * 0.81, 0.68);
        const k = f.vertex(root, n, 0.5, 0, paint, 0.43);
        f.vertex(rib, n, 0.5, 0.46, paint, 0.7);
        f.vertex(edge, n, 0.5 + 0.5 * s, 0.46, paint, 1.28);
        f.vertex(tip, n, 0.5, 1, paint, 1.21);
        f.tri(k, k + 1, k + 2);
        f.tri(k + 3, k + 1, k + 2);
        const thorn = add(tip, polar(0.11 * r, a, 0.098 * h));
        f.spear(tip, thorn, polar(0.013, a + 1.57, 0), bark);
      }
    }
  }
  if (!flower) return;
  if (level <= 1) return bloom(f, level);
  const tip: Vec3 = [0.02, 2.05, 0.08];
  for (let i = 0; i < 2; i++) f.spear([0, 0.2, 0], tip, polar(0.051, i * 1.57, 0), stem);
  for (let i = 0; i < 4; i++) {
    const b: Vec3 = [0.02, 1.29 + 0.176 * i, 0.05];
    f.spear(
      b,
      add(b, polar(0.174, i * 2.39, 0.234)),
      polar(0.104, i * 2.39 + 1.57, 0),
      [0.94, 0.36, 0.052, 7],
    );
  }
}

export function brush(f: Shape, level: Level) {
  const rng = random(123987);
  const base: Vec3 = [0, -0.122, 0];
  const leaf: Pigment = [0.482, 0.269, 0.065, 3];
  for (let i = 0; i < [15, 8, 6, 4][level]; i++) {
    const a = i * 2.3998;
    const width = 0.33 + 0.42 * rng();
    const h = (1.29 - width) * (0.81 + 0.31 * rng());
    const elbow = polar(width * 0.42, a, h * 0.43);
    const tip = polar(width, a, h);
    const half = polar([0.068, 0.11, 0.251, 0.349][level], a + 1.57, 0.046);
    if (level > 1) {
      f.spear(base, tip, half, tint(leaf, 0.61 + 0.61 * rng()), 0.35);
      continue;
    }
    if (!level) f.stem(base, elbow, 0.019, 0.011, bark, 4);
    else f.spear(base, elbow, polar(0.046, a + 1.57, 0), bark);
    f.blade(elbow, tip, add(elbow, polar(0.23, a, 0.19)), half, leaf);
    for (let j = 0; j < (level ? 3 : 11); j++) {
      const y = j * 2.399;
      const point = add(tip, polar(0.19 + 0.16 * rng(), y, rng() * 0.39 - 0.19));
      const color = tint(j % 5 ? leaf : straw, 0.75 + 0.73 * rng());
      if (!level) f.spear(elbow, point, polar(0.028, y + 1.57, 0), bark);
      f.sheet(
        add(elbow, add(point, elbow, -1), 0.29),
        point,
        polar(level ? 0.213 : 0.106, y + 1.57, 0.026),
        color,
      );
    }
  }
}
