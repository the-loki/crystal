import {
  box,
  type Color,
  cylinder,
  lathe,
  type MeshData,
  type MeshPart,
  merge,
  roundedBox,
  surface,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";
import type { Batch, Instance } from "@crystal/renderer";

export const origin: Vec3 = [1200, 180, -8750],
  hub: Vec3 = [1200, 548, -8750];
export const solarSite: Vec3 = [1200, 252, -8360];
export const sun: Vec3 = [0.12, 0.24, -1];
export const yaw = -Math.atan(sun[0]);
export const elevation = Math.atan(sun[1] / Math.hypot(sun[0], sun[2]));
export const tau = 2 * Math.PI;
export const zero: Vec3 = [0, 0, 0];
export const across: Vec3 = [0, 0, Math.PI / 2];
export const axial: Vec3 = [Math.PI / 2, 0, 0];

export const ivory: Color = [0.862, 0.839, 0.754];
export const ceramic: Color = [0.527, 0.591, 0.608];
export const orange: Color = [0.875, 0.121, 0.029, 0.9];
export const steel: Color = [0.304, 0.355, 0.373, 0.8];
export const iron: Color = [0.053, 0.08, 0.097, 0.8];
export const coal: Color = [0.014, 0.022, 0.027, 0.8];
export const glass: Color = [0.017, 0.105, 0.163, 0.7];
export const windowpane: Color = [0.026, 0.112, 0.147, 0.4];
export const concrete: Color = [0.421, 0.411, 0.375, 0.6];
export const amber: Color = [1, 0.317, 0.037, 0.5];
export const frost: Color = [0.258, 0.868, 1, 0.5];

export type Row = Batch & { instances: Instance[]; revision: number };
export interface Site {
  add(data: MeshData, models?: Float32Array[], variant?: number): Row;
  heightAt(x: number, z: number): number;
}
export type Update = (eye: Vec3, time: number, active: number, eclipse: number) => void;

export function ramp(x: number, start = 0, end = 1) {
  const t = Math.max(0, Math.min(1, (x - start) / (end - start)));
  return t * t * (3 - 2 * t);
}
export function polar(r: number, a: number, z = 0): Vec3 {
  return [Math.cos(a) * r, Math.sin(a) * r, z];
}

// Each floor describes the centre and half-extents of an eight-sided section.
type Floor = readonly [y: number, x: number, z: number, width: number, depth: number];
export class Frame {
  private readonly parts: MeshPart[] = [];
  add(mesh: MeshData, point: Vec3 = zero, rotation: Vec3 = zero) {
    this.parts.push({ mesh, model: transform(point, rotation) });
  }
  block(point: Vec3, size: Vec3, color: Color, r = 0, turn: Vec3 = zero) {
    this.add(r ? roundedBox(size, r, 1, color) : box(size, color), point, turn);
  }
  drum(point: Vec3, r: number, h: number, color: Color, top = r, n = 32, turn: Vec3 = zero) {
    this.add(cylinder(r, top, h, n, color), point, turn);
  }
  pipe(points: Vec3[], radius: number, color: Color, sides = 6) {
    this.parts.push({ mesh: tube(points, radius, sides, color) });
  }
  beam(a: Vec3, b: Vec3, width: number, height: number, color: Color) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const mid: Vec3 = [a[0] + dx * 0.5, a[1] + dy * 0.5, a[2] + dz * 0.5];
    this.block(mid, [width, height, Math.hypot(dx, dy, dz)], color, 0, [
      -Math.atan2(dy, Math.hypot(dx, dz)),
      Math.atan2(dx, dz),
      0,
    ]);
  }
  hoop(radius: number, width: number, z: number, depth: number, color: Color, sides = 128) {
    const l = z - depth * 0.5,
      h = z + depth * 0.5,
      r = radius + width;
    this.add(
      lathe(
        [
          [radius, l],
          [r, l],
          [r, h],
          [radius, h],
          [radius, l],
        ],
        sides,
        color,
      ),
      zero,
      axial,
    );
  }
  hull(floors: Floor[], color: Color, cut = 0.29) {
    const outline = floors.map(([y, x, z, w, d]) => {
      const b = Math.min(w, d) * cut;
      return [
        [-w + b, d],
        [w - b, d],
        [w, d - b],
        [w, b - d],
        [w - b, -d],
        [b - w, -d],
        [-w, b - d],
        [-w, d - b],
      ].map(([u, v]): Vec3 => [x + u, y, z + v]);
    });
    const n = outline.length - 1;
    for (let i = 0; i < 8; i++) {
      const next = (i + 1) % 8;
      this.parts.push({
        mesh: surface(1, n, (u, v) => outline[Math.round(n * v)][u ? next : i], color),
      });
      for (const k of [0, n]) {
        const [y, x, z] = floors[k];
        this.parts.push({
          mesh: surface(
            1,
            1,
            (u, v) => (v ? [x, y, z] : outline[k][u === Number(k > 0) ? next : i]),
            color,
            () => [0, k ? 1 : -1, 0],
          ),
        });
      }
    }
  }
  finish() {
    return merge(this.parts);
  }
}
