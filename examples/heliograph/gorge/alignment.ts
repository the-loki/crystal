import { type Color, type MeshData, transform, type Vec3 } from "@crystal/geometry";
import type { Row } from "../solar/frame.ts";

export {
  across,
  amber,
  axial,
  ceramic,
  coal,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  ramp,
  steel,
  tau,
  windowpane,
  zero,
} from "../solar/frame.ts";

export const enamel: Color = [0.025, 0.171, 0.224, 0.9];
export const marine: Color = [0.071, 0.311, 0.343, 0.9];
export const signal: Color = [0.998, 0.438, 0.023, 0.9];
export const red: Color = [0.653, 0.081, 0.025, 0.9];
export const road: Color = [0.062, 0.067, 0.071, 0.1];
export const sides = [-1, 1] as const;
export const halfSpan = 480;
export const halfDeck = 768;
export const roadHeight = 482;
export const mount = 688;
export const yaw = (-62 * Math.PI) / 180;
const c = Math.cos(yaw),
  s = Math.sin(yaw);

export function world(u: number, y: number, v: number): Vec3 {
  return [-7768 + u * c + v * s, y, 6392 + v * c - u * s];
}

export function model(u = 0, y = 0, v = 0, angle = 0) {
  return transform(world(u, y, v), [0, yaw + angle, 0]);
}
export interface Yard {
  ground(u: number, v: number): number;
  add(data: MeshData, models?: Float32Array[], variant?: number, range?: number): Row;
}
