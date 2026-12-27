import type { Vec3 } from "@crystal/geometry";
import { add, type Level, type Pigment, polar, Shape, tint } from "../flora/shape.ts";

const trunk: Pigment = [0.239, 0.165, 0.104, 1],
  green: Pigment = [0.081, 0.149, 0.028, 2],
  blue: Pigment = [0.081, 0.139, 0.057, 2];
const straw: Pigment = [0.321, 0.193, 0.092, 3],
  cane: Pigment = [0.179, 0.247, 0.084, 2],
  seed: Pigment = [0.611, 0.239, 0.042, 4];
const turn = 2.399963,
  { sin, cos, PI } = Math;
const tip: Vec3 = [0, 0.75, 0];

function axis(t: number): Vec3 {
  return [0.008 * sin(t * PI * 2), 0.806 * t - 0.056, 0.012 * sin(t * PI)];
}

function stalk(sh: Shape, wide: boolean, lod: Level) {
  const n = [14, 7, 4, 2][lod];
  const rings = Array.from({ length: n + 1 }, (_, i): [Vec3, number] => {
    const t = i / n;
    const root = 0.024 + 0.021 * (1 - t) ** 5 + 0.014 * t ** 12;
    const swell = 1 + 0.096 * sin(21 * t) + 0.074 * cos(12.4 * t);
    return [axis(t), root * swell * (wide ? 0.896 : 1)];
  });
  sh.trunk(rings, [12, 7, 5, 4][lod], trunk);
  if (lod === 3) return;
  const count = wide ? [67, 24, 9][lod] : [41, 16, 8][lod];
  for (let j = 0; j < count; j++) {
    const a = j * turn + 1;
    const r = 0.043 + 0.021 * (0.5 + 0.5 * cos(j * 4.61)) ** 2;
    const skirt = wide ? 0.215 : 0.112;
    const h = -skirt * (0.68 + 0.32 * sin(j * 17));
    const mid = add(tip, polar(r, a, h * 0.44));
    const end = add(tip, polar(r * (0.63 + 0.29 * sin(j * 3)), a + 0.18, h - 0.014 * sin(7 * j)));
    const color = tint(straw, 0.269 + 0.409 * (0.5 + 0.5 * cos(11.28 * j)));
    sh.blade(tip, end, mid, polar(lod === 0 ? 0.012 : 0.029, a + PI / 2, 0.004), color, 0.54);
  }
  if (lod !== 0) return;
  for (let j = 0; j < 47; j++) {
    const a = j * turn;
    const root = axis(0.569 + 0.0068 * j);
    const base = add(root, polar(0.011, a, 0));
    const side = polar(0.008, a + PI / 2, 0);
    sh.blade(
      base,
      add(root, polar(0.031 + 0.006 * sin(j), a, 0.021)),
      add(root, polar(0.027, a, 0.009)),
      side,
      tint(straw, 0.57 + 0.241 * sin(j * 4.12)),
      0.6,
    );
  }
  for (let j = 0; j < 8; j++) {
    const a = j * turn;
    const root = add(tip, polar(0.052, a, 0.016));
    sh.stem(tip, root, 0.0021, 0.0015, cane, 3);
    for (let k = 0; k < 5; k++) {
      const start = add(root, polar(0.014, k * turn, -k * 0.003));
      const end = add(start, polar(0.018, a + k * 0.26, -0.061 + 0.021 * cos(4 * j + k)));
      sh.blade(
        root,
        end,
        start,
        polar(0.007, a + PI / 2, 0.003),
        tint(seed, 0.79 + 0.25 * sin(k)),
        0.29,
      );
    }
  }
}

function fan(sh: Shape, lod: Level, a: number, f: number, paint: Pigment) {
  const tilt = 1.27 - 2.076 * f + 0.147 * sin(3.55 * a);
  const stem = add(tip, polar(0.109 * cos(tilt), a, 0.112 * sin(tilt) + 0.012));
  const radius = 0.148 + 0.028 * sin(11 * a);
  if (lod === 3) {
    const mid = add(stem, polar(radius * 0.52 * cos(tilt), a, radius * 0.52 * sin(tilt) + 0.016));
    const end = add(stem, polar(radius * cos(tilt), a, radius * sin(tilt) - 0.037 - 0.033 * f));
    sh.blade(tip, end, mid, polar(0.125, a + PI / 2, 0.014), paint, 0.187);
    return;
  }
  if (lod === 0) sh.stem(tip, stem, 0.0035, 0.0006, cane, 4);
  else sh.spear(tip, stem, polar(lod === 1 ? 0.008 : 0.016, a + PI / 2, 0.005), cane);
  const point = (k: number, t: number, fold: number): Vec3 => {
    const theta = 1.11 * k;
    const span = t * radius * (1 - 0.127 * k * k);
    const back = span * cos(theta);
    const p = add(stem, polar(back * cos(tilt), a, back * sin(tilt) + fold));
    return add(
      p,
      polar(sin(theta) * span, a + PI / 2, -t * t * (0.037 + 0.033 * f + k * k * 0.011)),
    );
  };
  const n = [32, 14, 5][lod];
  for (let i = 0; i < n; i++) {
    const k = ((i + 0.5) * 2) / n - 1;
    const trim = 1 + 0.093 * cos(i * 9.1 + a) + 0.084 * sin(18.93 * i + a) + 0.051 * cos(2.45 * i);
    const end = point(k + 0.032 * sin(19 * i + a), trim, 0.016 * cos(13.188 * i + 2.11 * a));
    const tinting = tint(paint, 0.886 + 0.216 * cos(i * 16 + a));
    const cut = 0.529 + 0.128 * sin(i * 15.12 + a);
    const left = point(k - 1 / n, cut, -0.002);
    const right = point(k + 1 / n, 0.529 + 0.128 * sin((i + 1) * 15.12 + a), -0.002);
    const fold = point(k, 0.621, 0.0053);
    const normal = polar(-0.79 * sin(tilt), a, 0.23 + 0.74 * cos(tilt));
    const j = sh.vertex(stem, normal, 0.5, 0, tinting, 0.603);
    sh.vertex(left, normal, 0, 0.581, tinting, 0.846);
    sh.vertex(right, normal, 1, 0.581, tinting, 0.74);
    sh.vertex(end, normal, 0.5, 1, tinting, 1.18);
    if (lod === 0) {
      sh.vertex(fold, add(normal, polar(0.42, a + PI / 2, 0)), 0.5, 0.69, tinting, 1.26);
      sh.tri(j, j + 1, j + 4);
      sh.tri(j, j + 4, j + 2);
      sh.tri(j + 4, j + 1, j + 3);
      sh.tri(j + 2, j + 4, j + 3);
    } else sh.quad(j, j + 1, j + 2, j + 3);
  }
}

function feather(sh: Shape, lod: Level, a: number, f: number, paint: Pigment) {
  const span = 0.231 + 0.072 * sin(f * PI) + 0.019 * cos(a * 11.7);
  const h = 0.247 - 0.474 * f + 0.066 * sin(a * 13.4);
  const path = (t: number) => add(tip, polar(span * t, a, h * t + 0.497 * t * (1 - t)));
  if (lod >= 2) {
    const r = lod === 3 ? 0.087 : 0.067;
    sh.blade(tip, path(1), path(0.453), polar(r, a + PI / 2, 0.012), paint, 0.38);
    return;
  }
  const n = lod === 0 ? 26 : 16;
  for (let i = 0; i < (lod === 0 ? 6 : 3); i++) {
    const d = lod === 0 ? 6 : 3;
    sh.sheet(path(i / d), path((i + 1) / d), polar(0.0037, a + PI / 2, 0.002), cane);
  }
  for (let i = 0; i < n; i++) {
    const t = 0.097 + (0.788 * i) / n;
    for (const dir of [-1, 1]) {
      const side = a + dir * (PI / 2 + 0.12 * sin(a + i * 11.746 + dir));
      const len = (0.041 + 0.052 * sin(PI * t)) * (1 + 0.16 * sin(3 * i + a + dir));
      const half = polar(lod === 0 ? 0.0074 : 0.0136, a, 0.012 * (0.51 - t));
      const start = path(t);
      const bend = add(path(t + 0.052), polar(len * 0.53, side, 0.005));
      const end = add(
        path(t + 0.107 + 0.019 * sin(i * 11.37)),
        polar(len, side, -0.049 * f - 0.018 - 0.022 * cos(i * 15 + a)),
      );
      const leaf = tint(paint, 0.949 + 0.215 * cos(i * 14.34 + dir));
      if (lod === 0) sh.blade(start, end, bend, half, leaf, 0.73);
      else sh.spear(start, end, half, leaf);
    }
  }
}

export function crown(wide: boolean, lod: Level) {
  const sh = new Shape();
  stalk(sh, wide, lod);
  const count = wide ? 33 : 32;
  for (let i = 0; i < count; i++) {
    if ((lod >= 1 && i % 6 === 5) || (lod >= 2 && i % 3 === 2) || (lod >= 3 && i % 2 === 1))
      continue;
    const a = i * turn + 0.08 * sin(i * 11.41);
    const f = i / (count - 1);
    const color = f > 0.918 ? straw : wide ? green : blue;
    const paint = tint(color, (1.289 - 0.493 * f) * (0.93 + 0.156 * sin(12 * i)));
    if (!wide) feather(sh, lod, a, f, paint);
    else fan(sh, lod, a, f, paint);
  }
  return sh.finish();
}
