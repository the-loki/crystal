import {
  type Color,
  type MeshData,
  type MeshPart,
  merge,
  type Paint,
  sphere,
  surface,
  torus,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";

// The fourth channel selects a finish inside the suit's material.
export const bronze: Color = [0.031, 0.093, 0.091, 1];
export const jade: Color = [0.029, 0.166, 0.136, 1];
export const black: Color = [0.011, 0.022, 0.031, 1];
export const brass: Color = [0.311, 0.114, 0.039, 0.9];
export const gold: Color = [0.686, 0.344, 0.089, 0.9];
export const pale: Color = [0.89, 0.568, 0.25, 0.9];
export const steel: Color = [0.61, 0.69, 0.69, 0.9];
export const hide: Color = [0.045, 0.016, 0.01, 0.8];
export const boot: Color = [0.022, 0.016, 0.019, 0.8];
export const silk: Color = [0.186, 0.006, 0.011, 0.7];
export const red: Color = [0.328, 0.009, 0.013, 0.7];
export const glow: Color = [0.012, 0.93, 0.88, 0.6];
export const pearl: Color = [0.36, 0.99, 0.96, 0.6];
export const hair: Color = [0.018, 0.027, 0.042, 0.5];
export const tau = Math.PI * 2;
export type Course = readonly [
  y: number,
  halfWidth: number,
  halfDepth: number,
  z?: number,
  dip?: number,
  x?: number,
];
type Point = (t: number) => Vec3;
const zero: Vec3 = [0, 0, 0];

export function plus(a: Vec3, b: Vec3, k = 1): Vec3 {
  return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2],
    z = a[0] * b[1] - a[1] * b[0];
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}
export function curve(a: Vec3, b: Vec3, c: Vec3): Point {
  return (t) => plus(plus(plus(zero, a, (1 - t) ** 2), b, 2 * t * (1 - t)), c, t * t);
}
export function profile([y, w, d, z = 0, dip = 0, x = 0]: Course, angle: number): Vec3 {
  const side = Math.sin(angle),
    front = Math.cos(angle);
  return [x + w * side, y - dip * (1 - Math.abs(side)), z + front * d];
}

export class Forge {
  private parts: MeshPart[] = [];
  add(mesh: MeshData, center?: Vec3, angles?: Vec3, size?: Vec3 | number) {
    this.parts.push(center ? { mesh, model: transform(center, angles, size) } : { mesh });
  }
  ell(center: Vec3, size: Vec3, color: Color, angles?: Vec3, sides = 16) {
    this.add(sphere(1, sides, Math.ceil(sides * 0.56), color), center, angles, size);
  }
  rivet(center: Vec3, size = 0.004, color: Color = gold) {
    this.ell(center, [size, size, size], color, zero, 9);
  }
  halo(
    center: Vec3,
    r: number,
    width: number,
    color: Color,
    angles: Vec3 = [1.5708, 0, 0],
    sides = 40,
  ) {
    this.add(torus(r, width, sides, 8, color), center, angles);
  }
  shell(rows: readonly Course[], color: Paint, sides = 32) {
    this.add(
      surface(
        sides,
        rows.length - 1,
        (u, v) => profile(rows[Math.round(v * (rows.length - 1))], u * tau),
        color,
      ),
    );
  }
  edge(row: Course, radius: number, color: Color = gold, from = 0, to = tau, sides = 40) {
    this.trace((t) => profile(row, from + (to - from) * t), radius, color, sides);
  }
  wire(points: readonly Vec3[], radius: number | ((t: number) => number), color: Paint, sides = 7) {
    this.add(tube(points, radius, sides, color));
  }
  trace(
    path: Point,
    radius: number | ((t: number) => number),
    color: Paint,
    steps = 10,
    sides = 7,
  ) {
    this.wire(
      Array.from({ length: steps + 1 }, (_, i) => path(i / steps)),
      radius,
      color,
      sides,
    );
  }
  leaf(a: Vec3, b: Vec3, width: Vec3, depth: number, color: Paint, bend: Vec3 = zero) {
    const normal = cross(plus(b, a, -1), width);
    this.add(
      surface(
        14,
        10,
        (u, v) => {
          const t = v ** 1.22;
          const s = Math.max(0.012, Math.sin(Math.PI * t) ** 0.66);
          const p = plus(plus(a, plus(b, a, -1), v), bend, 4 * v * (1 - v));
          return plus(plus(p, width, s * Math.cos(tau * u)), normal, s * depth * Math.sin(tau * u));
        },
        color,
      ),
    );
  }
  finish() {
    return merge(this.parts);
  }
}
