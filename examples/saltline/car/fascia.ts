import { depth, front, rear } from "./body.ts";
import type { Kind } from "./finishes.ts";
import { type Color, ink, type Kit, mix, path, steel, tau, type Vec3 } from "./kit.ts";

export function face(dir: number, x: number, y: number, offset: number): Vec3 {
  return [x, y, depth(dir > 0 ? front : rear, x, y) + offset * dir];
}

type End = (u: number) => readonly [number, number];
export function panel(
  kit: Kit,
  dir: number,
  kind: Kind,
  lower: End,
  upper: End,
  offset: number,
  color: Color,
  n = 36,
) {
  const point = (u: number, v: number) => {
    const a = lower(u),
      b = upper(u);
    return face(dir, mix(a[0], b[0], v), mix(a[1], b[1], v), offset);
  };
  kit.patch(kind, n, 5, point, color);
  return point;
}

export function honeycomb(
  kit: Kit,
  dir: number,
  x0: number,
  y0: number,
  nx: number,
  ny: number,
  r: number,
  offset: number,
  inside: (x: number, y: number) => boolean,
) {
  if (!kit.hero) return;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + (i + (j % 2) * 0.5) * 1.73205 * r,
        y = y0 + j * r * 1.5;
      if (!inside(x, y)) continue;
      const loop = (radius: number, z: number) =>
        path(6, (t) => {
          const a = tau * t + Math.PI / 6;
          return face(dir, x + radius * Math.cos(a), y + radius * Math.sin(a), z);
        });
      const inner = loop(r * 0.864, offset);
      kit.strip("metal", loop(r, offset), inner, [0.095, 0.107, 0.129, 0.75]);
      kit.strip("trim", inner, loop(r * 0.85, offset - 0.006), ink);
    }
  }
}

export function badge(kit: Kit, at: (x: number, y: number) => Vec3, w: number) {
  kit.both(() => {
    const part = (x: number, y: number) => at(x * w, y * w);
    const top = [part(0, -0.36), part(0.46, 0.18), part(1, 0.39)];
    const bottom = [part(0, -0.54), part(0.46, 0.002), part(0.94, 0.304)];
    kit.strip("metal", bottom, top, steel);
    kit.line("metal", top, w * 0.039, [0.95, 0.95, 0.94], 6);
    kit.strip(
      "metal",
      [part(0.04, -0.22), part(0.368, 0.18)],
      [part(0.024, 0.21), part(0.313, 0.32)],
      [0.5, 0.55, 0.65],
    );
  });
}
