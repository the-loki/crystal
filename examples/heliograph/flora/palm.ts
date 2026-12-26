import type { Vec3 } from "@crystal/geometry";
import { random, tau } from "./habitat.ts";
import { add, type Level, type Pigment, polar, type Shape, tint } from "./shape.ts";

const husk: Pigment = [0.201, 0.112, 0.057, 1],
  frond: Pigment = [0.096, 0.216, 0.037, 6];
const thatch: Pigment = [0.409, 0.206, 0.048, 6],
  vein: Pigment = [0.246, 0.345, 0.049, 6];

function crown(f: Shape, root: Vec3, a: number, i: number, level: Level) {
  const n = [29, 18, 12, 10][level];
  const u = i / n;
  const r = (0.29 + 0.046 * Math.sin(i * 57)) * (0.65 + 0.35 * Math.sin(u * Math.PI));
  const h = 0.25 - 0.386 * u;
  const paint = tint(u > 0.83 ? thatch : frond, 1.2 - 0.61 * u);
  const spine = (t: number) => add(root, polar(t * r, a, h * t + 0.46 * t * (1 - t)));
  if (level >= 2) {
    const side = polar(0.109, a + 1.57, 0.012);
    f.blade(root, spine(1), spine(0.48), side, [paint[0], paint[1], paint[2], 10]);
    return;
  }
  for (let j = 0; j < (level ? 2 : 6); j++) {
    const k = level ? 2 : 6;
    const b = spine(j / k),
      c = spine((j + 1) / k);
    f.spear(b, c, polar(0.013, a + 1.57, 0.009), vein);
  }
  for (const s of [-1, 1]) {
    const count = level ? 6 : 19;
    for (let j = 0; j < count; j++) {
      const t = 0.15 + (0.84 * j) / count;
      const width = (level ? 0.044 : 0.012) * (0.86 + 0.17 * Math.cos(j * 3.71));
      const delta = (0.037 + 0.066 * Math.sin(Math.PI * t)) * (1 - 0.22 * u);
      const half = polar(width, a, (h + 0.46 * (1 - 2 * t)) * width * 2.31);
      const b = spine(t);
      const c = add(
        spine(Math.min(1, t + 0.16)),
        polar(delta, a + 1.571 * s, -delta * (0.34 + 0.61 * u)),
      );
      const color = tint(j % 8 ? paint : vein, 0.86 + 0.17 * Math.sin(j * 14.2));
      if (!level)
        f.blade(
          b,
          c,
          add(spine(t + 0.071), polar(delta * 0.52, a + 1.571 * s, 0.009)),
          half,
          color,
          0.79,
        );
      else f.spear(b, c, half, color, 0.54);
    }
  }
}

function fan(f: Shape, root: Vec3, level: Level, rng: () => number) {
  const count = level ? 16 : 23;
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + 0.17;
    const u = i / count;
    const r = 0.113 + 0.074 * Math.sin(u * Math.PI);
    const h = 0.188 - 0.281 * u;
    const stem = add(root, polar(r, a, h));
    const leaves = level ? 8 : 21;
    const paint = tint(u > 0.77 ? thatch : frond, 1.13 - u * 0.49);
    if (level) f.spear(root, stem, polar(0.016, a + 1.57, 0), vein);
    else f.stem(root, stem, 0.006, 0.004, vein, 4);
    for (let j = 0; j < leaves; j++) {
      const lateral = 0.96 * ((2 * j) / (leaves - 1) - 1);
      const len = 0.094 + 0.046 * rng();
      const tip = add(stem, polar(len, a + lateral, h * 0.57 - 0.021 + 0.014 * rng()));
      const rib = add(stem, polar(len * 0.58, a + lateral * 0.91, h * 0.32 + 0.013));
      const half = polar(level ? 0.024 : 0.009, a + lateral + 1.57, 0.0023);
      if (level) f.spear(stem, tip, half, paint);
      else f.blade(stem, tip, rib, half, tint(paint, 0.84 + 0.34 * rng()), 0.12);
    }
  }
}

export function palm(f: Shape, level: Level, wide: boolean) {
  const stem = (t: number): Vec3 => [
    wide ? 0.074 * Math.sin(t * 4.8) : 0.122 * t * t + 0.019 * t,
    0.796 * t - 0.077,
    0.033 * Math.sin(t * 3.5),
  ];
  const pieces = [13, 6, 4, 2][level];
  const sections = Array.from({ length: pieces + 1 }, (_, i): [Vec3, number] => {
    const t = i / pieces;
    return [stem(t), 0.022 + (1 - t) ** 5 * 0.017 + 0.009 * t ** 9];
  });
  f.trunk(sections, [10, 6, 4, 3][level], husk);
  const root = stem(1);
  const high = add(root, [0, 0.061, 0]);
  if (level < 3) f.stem(add(root, [0, -0.028, 0]), high, 0.047, 0.036, husk, 8);
  if (level >= 2) {
    const layers = level === 2 ? 9 : 4;
    for (let i = 0; i < layers; i++) {
      const a = i * 2.4;
      const lower = add(root, polar(0.078, a, -0.091 - 0.079 * Math.sin(1.66 * i) ** 2));
      f.blade(
        high,
        lower,
        add(root, polar(0.093, a, -0.027)),
        polar(0.055, a + 1.57, 0.007),
        tint(thatch, 0.47 + 0.23 * Math.sin(i)),
      );
    }
  }
  const rng = random(98);
  for (let i = 0; i < (level === 0 ? 52 : level === 1 ? 19 : 0); i++) {
    const a = i * 2.39996,
      h = 0.03 - 0.16 * rng();
    const lower = add(root, polar(0.043 + 0.058 * rng(), a, h - 0.084));
    const side = polar(0.028, a + 1.57, 0.002);
    const shade = tint(thatch, 0.34 + rng() * 0.53);
    f.blade(high, lower, add(root, polar(0.071, a, h * 0.5)), side, shade);
  }
  if (wide && level < 2) fan(f, high, level, rng);
  else for (let i = 0; i < [29, 18, 12, 10][level]; i++) crown(f, high, i * 2.39996, i, level);
  if (level === 0) {
    for (let i = 0; i < 14; i++) {
      const a = (i * tau) / 14;
      f.blade(
        [0, 0.083, 0],
        polar(0.074, a, -0.026),
        polar(0.034, a, 0.038),
        polar(0.012, a + 1.57, 0.017),
        husk,
      );
    }
  }
}
