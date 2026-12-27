import { type Color, type MeshData, transform, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import type { Row } from "../solar/frame.ts";

export { across, axial, Frame, ramp, tau, zero } from "../solar/frame.ts";
export const sides = [-1, 1] as const;
export const yaw = 0.249;
const c = Math.cos(yaw),
  s = Math.sin(yaw);

// The river leaves the canyon toward +u. Positive v is the right bank downstream.
export function world(u: number, y: number, v: number): Vec3 {
  return [-2944 + c * u + s * v, y, 4928 + c * v - s * u];
}
export function model(u = 0, y = 0, v = 0, angle = 0) {
  return transform(world(u, y, v), [0, yaw + angle, 0]);
}
export const relicSites = [
  { id: "headgate", position: world(96, 389, -62) },
  { id: "tailrace", position: world(82, 55, 72) },
  { id: "skywalk", position: world(788, 455, -434) },
] as const;

export const bone: Color = [0.584, 0.489, 0.341, 0.9];
export const cement: Color = [0.328, 0.294, 0.258, 0.9];
export const chalk: Color = [0.806, 0.734, 0.558, 0.9];
export const slate: Color = [0.185, 0.166, 0.144, 0.9];
export const ore: Color = [0.243, 0.082, 0.038, 0.8];
export const rust: Color = [0.448, 0.119, 0.043, 0.8];
export const iron: Color = [0.058, 0.065, 0.059, 0.8];
export const ash: Color = [0.121, 0.142, 0.138, 0.8];
export const ochre: Color = [0.965, 0.422, 0.041, 0.7];
export const jade: Color = [0.027, 0.177, 0.171, 0.7];
export const sea: Color = [0.012, 0.072, 0.085, 0.7];
export const amber: Color = [1, 0.311, 0.043, 0.5];
export const melt: Color = [0.217, 1, 0.765, 0.5];

export type Tick = (time: number, active: number, craft: Vec3, darkness: number) => void;
export interface Yard {
  lamp(at: Vec3, color: Vec3, radius: number, phase?: number): void;
  animate(tick: Tick): void;
  heightAt: HeightAt;
  add(mesh: MeshData, models?: Float32Array[], variant?: number): Row;
}
