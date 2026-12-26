import { type Color, transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import type { Frame } from "../solar/frame.ts";

export const ridgeSite: Vec3 = [12804, 1928, -1552];
export const platform: Vec3 = [12804, 1918, -1552];
export const summit: Vec3 = [12944, 1926, -1552];
export const red: Color = [0.713, 0.042, 0.011, 0.9];
export const yellow: Color = [0.943, 0.397, 0.025, 0.9];
export const slate: Color = [0.117, 0.178, 0.202, 0.9];
export const ice: Color = [0.053, 0.39, 0.43, 0.9];
export const bulb: Color = [1, 0.094, 0.02, 0.5];

export type HeightAt = (x: number, z: number) => number;
export interface Collider {
  center: Vec3;
  size: Vec3;
  yaw?: number;
}
export interface Group {
  name: string;
  model: Frame;
  poses: Float32Array[];
  variant?: number;
  near?: number;
  distant?: { model: Frame; from: number };
  moving?: boolean;
  shadow?: boolean;
}
export type Mount = (options: Group) => Instance[];

export function base(at: Vec3, yaw = 0) {
  return transform(at, [0, yaw, 0]);
}
export function offset([x, y, z]: Vec3, u: number, v: number, w: number): Vec3 {
  return [x + u, y + v, z + w];
}

export function path(steps: number, point: (t: number) => Vec3): Vec3[] {
  return Array.from({ length: steps + 1 }, (_, i) => point(i / steps));
}
