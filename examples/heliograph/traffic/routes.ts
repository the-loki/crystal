import { type Color, type MeshData, transform, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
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
export const trafficSites = [
  { id: "leviathan", position: [-1024, 376, 2680] },
  { id: "windgate", position: [-2456, 378, -4416] },
  { id: "eastport", position: [8224, 158, -2016] },
  { id: "beacon", position: [5872, 155, 7224] },
] as const;
export const [carrier, gate, harbor, mast] = trafficSites.map((site) => site.position);
export const yaw = 0.34;
const c = Math.cos(yaw),
  s = Math.sin(yaw);
export const sides = [-1, 1] as const;

export const petrol: Color = [0.012, 0.083, 0.119, 0.9];
export const cobalt: Color = [0.037, 0.224, 0.298, 0.9];
export const vermilion: Color = [0.782, 0.079, 0.028, 0.9];
export const yellow: Color = [0.976, 0.475, 0.036, 0.9];

export function berth(x = 0, y = 0, z = 0): Vec3 {
  return [carrier[0] + c * x + s * z, carrier[1] + y, carrier[2] + c * z - s * x];
}
export function moored(x = 0, y = 0, z = 0, angle = 0) {
  return transform(berth(x, y, z), [0, yaw + angle, 0]);
}
export type Allows = (x: number, z: number, r: number) => boolean;
export interface Landing {
  heightAt: HeightAt;
  allows: Allows;
  add(data: MeshData, models?: Float32Array[], variant?: number, range?: number): Row;
}
