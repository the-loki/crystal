import type { Vec3 } from "@crystal/geometry";

export { plus, tau } from "../hero/forge.ts";
export const amber: Vec3 = [1, 0.234, 0.026],
  violet: Vec3 = [0.618, 0.059, 1],
  sun: Vec3 = [1, 0.677, 0.253],
  ice: Vec3 = [0.389, 0.901, 1];
export const jade: Vec3 = [0.018, 0.943, 0.72],
  red: Vec3 = [1, 0.056, 0.018],
  up: Vec3 = [0, 1, 0];
export function hash(i: number) {
  let v = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
export function clamp(n: number) {
  return Math.min(1, Math.max(0, n));
}
export function blend(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function energy(stage?: 1 | 2) {
  return stage === 2 ? violet : amber;
}
export function unit(v: Vec3): Vec3 {
  const d = Math.hypot(...v);
  return d < 1e-6 ? [0, 0, 1] : [v[0] / d, v[1] / d, v[2] / d];
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function lateral(a: Vec3): Vec3 {
  return unit(cross(a, Math.abs(a[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0]));
}
