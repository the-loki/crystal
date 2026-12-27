import type { Vec3 } from "./types.ts";

export function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(...v);
  if (!length || !Number.isFinite(length)) throw new RangeError("Zero or invalid direction");
  return [v[0] / length, v[1] / length, v[2] / length];
}

export function addScaled(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
}

export function scale(v: Vec3, s: number): Vec3 {
  return [s * v[0], s * v[1], s * v[2]];
}
