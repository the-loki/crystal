import { type Color, type MeshData, transform, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { Frame, type Row } from "../solar/frame.ts";
import { world, yaw } from "./placement.ts";

export { across, axial, Frame, ramp, tau, zero } from "../solar/frame.ts";
export const sides = [-1, 1] as const;
export { world, yaw };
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

export type Tick = (
  time: number,
  active: number,
  craft: Vec3,
  darkness: number,
  wind: number,
) => void;
export interface Yard {
  lamp(at: Vec3, color: Vec3, radius: number, phase?: number): void;
  animate(tick: Tick): void;
  heightAt: HeightAt;
  add(mesh: MeshData, models?: Float32Array[], variant?: number): Row;
}

// Keep the extents used by GPU visibility and local reflection capture
// near one neighbourhood even when all pieces share the same material.
function district(u: number, v: number) {
  if (v > 0 && u > 340) return u > 920 ? 6 : 5;
  if (u < -336) return 0;
  if (u < 335) return 1;
  if (u < 733) return 2;
  return u < 1105 ? 3 : 4;
}

export function districtMeshes() {
  const parcels = new Map<number, Frame>();
  function at(u: number, v: number) {
    const wing = district(u, v);
    let f = parcels.get(wing);
    if (!f) {
      f = new Frame();
      parcels.set(wing, f);
    }
    return f;
  }
  function upload(yard: Yard, variant = 2100) {
    for (const f of parcels.values()) yard.add(f.finish(), undefined, variant);
  }
  return { at, upload };
}
