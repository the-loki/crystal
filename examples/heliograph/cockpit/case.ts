import { type Color, surface, type Vec3 } from "@crystal/geometry";
import type { Frame } from "../solar/frame.ts";

export const carbon: Color = [0.026, 0.038, 0.046, 0.2];
export const gasket: Color = [0.009, 0.012, 0.016, 0.1];
export const alloy: Color = [0.23, 0.251, 0.262, 0.8];
export const basalt: Color = [0.075, 0.097, 0.109, 0.8];
export const porcelain: Color = [0.56, 0.548, 0.465, 0.9];
export const lacquer: Color = [0.766, 0.111, 0.034, 0.9];
export const filter: Color = [0.003, 0.011, 0.014, 0.3];
export const cyan: Color = [0.127, 0.765, 0.79, 0.5];
export const honey: Color = [1, 0.302, 0.034, 0.5];
export const sides = [-1, 1] as const;

// A rolled lip, a straight wall and a rear bevel around a clipped instrument outline.
type Ring = readonly [w: number, h: number, depth: number, r: number];
function corner([w, h, z, r]: Ring, n: number): Vec3 {
  const x = [w - r, -w + r, -w, -w, -w + r, w - r, w, w][n];
  const y = [h, h, h - r, r - h, -h, -h, r - h, h - r][n];
  return [x, y, z];
}
export function housing(
  f: Frame,
  w: number,
  h: number,
  d: number,
  r: number,
  c: Color,
  lip = 0.009,
) {
  const bevel = Math.min(lip, d * 0.31, r * 0.7);
  // Keep the straight tangencies in order even on clips narrower than twice the lip.
  const rings: Ring[] = [
    [w - bevel, h - bevel, -d, r - bevel],
    [w, h, bevel - d, r],
    [w, h, -bevel, r],
    [w - bevel, h - bevel, 0, r - bevel],
  ];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    f.add(surface(1, 3, (u, v) => corner(rings[Math.round(v * 3)], u ? j : i), c));
    for (const k of [0, 3]) {
      const ring = rings[k];
      f.add(
        surface(
          1,
          1,
          (u, v) => (v ? [0, 0, ring[2]] : corner(ring, u === Number(k > 0) ? j : i)),
          c,
        ),
      );
    }
  }
}

export function softPanel(width: number, height: number, c: Color) {
  return surface(1, 1, (u, v) => [(u - 0.5) * width, (v - 0.5) * height, 0], c);
}

export function rim(
  f: Frame,
  w: number,
  h: number,
  z: number,
  r: number,
  width: number,
  d: number,
  c: Color,
) {
  const band: Ring[] = [
    [w, h, z - d, r],
    [w - 0.24 * width, h - 0.24 * width, z, r - 0.14 * width],
    [w - 0.83 * width, h - 0.83 * width, z, r - 0.46 * width],
    [w - width, h - width, z - d, r - 0.584 * width],
  ];
  for (let i = 0; i < 8; i++) {
    f.add(surface(1, 3, (u, v) => corner(band[Math.round(v * 3)], u ? (i + 1) % 8 : i), c));
  }
}
