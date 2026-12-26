import type { Color, Vec2, Vec3 } from "@crystal/geometry";
import { curve, Forge, tau } from "../hero/forge.ts";

export { curve, Forge, tau };
export const rock: Color = [0.221, 0.162, 0.108, 1];
export const ivory: Color = [0.46, 0.353, 0.217, 1];
export const slate: Color = [0.091, 0.074, 0.069, 1];
export const iron: Color = [0.038, 0.029, 0.034, 0.9];
export const basalt: Color = [0.017, 0.012, 0.02, 0.9];
export const rust: Color = [0.244, 0.062, 0.025, 0.9];
export const bronze: Color = [0.398, 0.166, 0.057, 0.8];
export const gold: Color = [0.721, 0.356, 0.096, 0.8];
export const lip: Color = [0.863, 0.615, 0.246, 0.8];
export const ash: Color = [0.063, 0.019, 0.011, 0.7];
export const heat: Color = [1, 0.117, 0.008, 0.6];
export const spark: Color = [1, 0.56, 0.077, 0.5];

function normal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const l = c[0] - a[0],
    m = c[1] - a[1],
    n = c[2] - a[2];
  const u = y * n - z * m,
    v = z * l - x * n,
    w = x * m - y * l;
  const length = Math.hypot(u, v, w);
  if (length < 1e-9) throw Error("Degenerate stone facet");
  return [u / length, v / length, w / length];
}

export function plate(
  f: Forge,
  outline: readonly Vec2[],
  z: number,
  d: number,
  color: Color,
  rim: Color = color,
  b = 0.12,
) {
  const n = outline.length;
  const x = outline.reduce((a, p) => a + p[0], 0) / n;
  const y = outline.reduce((a, p) => a + p[1], 0) / n;
  const winding = outline.reduce(
    (a, [u, v], i) => a + u * outline[(i + 1) % n][1] - v * outline[(i + 1) % n][0],
    0,
  );
  const points = winding > 0 ? outline : [...outline].reverse();
  const values: number[] = [];
  const indices: number[] = [];
  function triangle(a: Vec3, b: Vec3, c: Vec3, paint: Color) {
    const up = normal(a, b, c);
    for (const p of [a, b, c]) {
      indices.push(indices.length);
      values.push(...p, ...up, p[0] * 1.2 + p[2] * 0.31, p[1] * 1.27 + p[2] * 0.38, ...paint);
    }
  }
  const point = (i: number, level: number, inset: number): Vec3 => {
    const [px, py] = points[i % n];
    return [px + (x - px) * inset, py + (y - py) * inset, z - d * level];
  };
  for (let i = 0; i < n; i++) {
    const a = point(i, 0, b),
      c = point(i + 1, 0, b);
    const p = point(i, 0.17, 0),
      q = point(i + 1, 0.17, 0);
    const u = point(i, 1, 0.035),
      v = point(i + 1, 1, 0.035);
    triangle([x, y, z], a, c, color);
    triangle(a, p, c, rim);
    triangle(p, q, c, rim);
    triangle(p, u, q, color);
    triangle(u, v, q, color);
    triangle([x, y, z - d], v, u, color);
  }
  f.add({ vertices: new Float32Array(values), indices: new Uint32Array(indices) });
}
export function diamond(
  f: Forge,
  [x, y, z]: Vec3,
  w: number,
  h: number,
  color: Color,
  outline: Color = bronze,
) {
  plate(
    f,
    [
      [x, y + h],
      [x + w, y],
      [x, y - h],
      [x - w, y],
    ],
    z,
    w * 0.7,
    color,
    outline,
    0.22,
  );
}

export function engine(f: Forge, x: number, y: number, z: number, r: number, teeth = 12) {
  f.ell([x, y, z], [r, r, r * 0.32], basalt, undefined, 24);
  for (const [ratio, width, depth, c] of [
    [0.94, 0.08, 0.108, bronze],
    [0.82, 0.024, 0.19, gold],
    [0.69, 0.06, 0.216, iron],
    [0.58, 0.037, 0.3, heat],
    [0.47, 0.075, 0.31, bronze],
  ] as const) {
    f.halo([x, y, z + depth * r], ratio * r, width * r, c, undefined, 32);
  }
  for (let j = 0; j < teeth; j++) {
    const angle = (tau * j) / teeth;
    const p = (rad: number, l: number): Vec3 => [
      x + Math.sin(angle) * rad * r,
      y + Math.cos(angle) * rad * r,
      z + l * r,
    ];
    f.wire([p(0.712, 0.247), p(0.879, 0.206)], 0.032 * r, j % 3 ? bronze : gold, 6);
    if (j % 2 === 0) f.rivet(p(0.727, 0.293), 0.037 * r, spark);
  }
  f.ell([x, y, z + 0.32 * r], [0.392 * r, 0.392 * r, 0.147 * r], heat, undefined, 18);
  diamond(f, [x, y, z + 0.492 * r], 0.151 * r, 0.368 * r, spark, heat);
}
export function barbs(f: Forge, a: Vec3, b: Vec3, c: Vec3, r: number) {
  const path = curve(a, b, c);
  f.trace(path, (t) => r * (1 - t) ** 0.84 + 0.001, iron, 18, 10);
  for (let j = 0; j < 8; j++) {
    const start = 0.037 + 0.093 * j;
    f.wire(
      [path(start), path(start + 0.038)],
      r * (1.07 - start) ** 0.84,
      j % 2 ? bronze : slate,
      9,
    );
    if (j % 2 === 0)
      f.wire([path(start + 0.038), path(start + 0.05)], r * (1.06 - start) ** 0.84, gold, 9);
  }
  f.wire([path(0.81), path(0.92), path(1)], (t) => r * 0.26 * (1 - t) + 0.001, lip, 10);
}
