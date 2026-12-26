import type { MeshData, Vec3 } from "@crystal/geometry";
import { tau } from "./habitat.ts";
export type Level = 0 | 1 | 2 | 3;
export type Pigment = readonly [r: number, g: number, b: number, section: number];

export function tint([r, g, b, s]: Pigment, gain: number): Pigment {
  return [r * gain, g * gain, b * gain, s];
}
export function add([x, y, z]: Vec3, [u, v, w]: Vec3, t = 1): Vec3 {
  return [x + t * u, y + t * v, z + t * w];
}
export function polar(radius: number, angle: number, y: number): Vec3 {
  return [radius * Math.cos(angle), y, radius * Math.sin(angle)];
}
function unit([x, y, z]: Vec3): Vec3 {
  const d = Math.hypot(x, y, z);
  return d < 1e-8 ? [0, 1, 0] : [x / d, y / d, z / d];
}
function cross([a, b, c]: Vec3, [u, v, w]: Vec3): Vec3 {
  return [b * w - c * v, c * u - a * w, a * v - b * u];
}
const up: Vec3 = [0, 1, 0];

export class Shape {
  private readonly points: number[] = [];
  private readonly elements: number[] = [];
  vertex(p: Vec3, n: Vec3, u: number, v: number, paint: Pigment, value = 1) {
    const [r, g, b, section] = paint;
    const i = this.points.length / 12;
    this.points.push(
      p[0],
      p[1],
      p[2],
      ...unit(n),
      u,
      v,
      r * value,
      g * value,
      b * value,
      section * 0.1,
    );
    return i;
  }
  tri(a: number, b: number, c: number) {
    this.elements.push(a, b, c);
  }
  quad(a: number, b: number, c: number, d: number) {
    this.elements.push(a, b, c, c, b, d);
  }
  // Leaf planes are two-sided. Smooth upward-biased normals approximate the
  // many subpixel blades contributing to each patch at flight altitude.
  spear(a: Vec3, b: Vec3, half: Vec3, paint: Pigment, shade = 0.58) {
    const n = unit(cross(half, add(b, a, -1)));
    const normal = add([0, 0.73, 0], n, n[1] < 0 ? -1 : 1);
    const i = this.vertex(add(a, half, -1), normal, 0, 0, paint, shade);
    this.vertex(add(a, half), normal, 1, 0, paint, shade);
    this.vertex(b, normal, 0.5, 1, paint, 1.13);
    this.tri(i, i + 1, i + 2);
  }
  blade(a: Vec3, b: Vec3, m: Vec3, half: Vec3, paint: Pigment, foot = 0.18) {
    const n = unit(cross(half, add(b, a, -1)));
    const normal = add([0, 0.62, 0], n, n[1] < 0 ? -1 : 1);
    const i = this.vertex(add(a, half, -foot), normal, 0, 0, paint, 0.48);
    this.vertex(add(a, half, foot), normal, 1, 0, paint, 0.48);
    this.vertex(add(m, half, -1), normal, 0, 0.53, paint);
    this.vertex(add(m, half), normal, 1, 0.53, paint);
    this.vertex(b, normal, 0.5, 1, paint, 1.24);
    this.quad(i, i + 1, i + 2, i + 3);
    this.tri(i + 2, i + 3, i + 4);
  }
  sheet(a: Vec3, b: Vec3, half: Vec3, paint: Pigment) {
    const n = unit(cross(half, add(b, a, -1)));
    const normal = add([0, 0.91, 0], n, n[1] < 0 ? -1 : 1);
    const i = this.vertex(add(a, half, -1), normal, 0, 0, paint, 0.46);
    this.vertex(add(a, half), normal, 1, 0, paint, 0.56);
    this.vertex(add(b, half, -1), normal, 0, 1, paint, 1.29);
    this.vertex(add(b, half), normal, 1, 1, paint, 1.1);
    this.quad(i, i + 1, i + 2, i + 3);
  }
  trunk(rings: readonly (readonly [Vec3, number])[], sides: number, paint: Pigment) {
    const first = this.points.length / 12;
    for (let j = 0; j < rings.length; j++) {
      const [center, radius] = rings[j];
      for (let i = 0; i <= sides; i++) {
        const u = i / sides,
          a = u * tau;
        const groove = Math.sin(a * 5 + j * 0.28) * 0.108 + 0.042 * Math.sin(11 * a);
        const point = add(center, polar(radius * (1 + groove), a, 0));
        const n = polar(1, a + 0.22 * Math.sin(a * 5 + j * 0.28), 0.07);
        const v = j / (rings.length - 1);
        this.vertex(point, n, u, v, paint, (0.44 + 0.56 * Math.min(1, v * 3)) * (1 + groove * 2.2));
        if (i && j) {
          const k = first + j * (sides + 1) + i;
          this.quad(k - sides - 2, k - 1, k - sides - 1, k);
        }
      }
    }
  }
  stem(a: Vec3, b: Vec3, r: number, top: number, color: Pigment, sides = 5) {
    const axis = unit(add(b, a, -1));
    const l = unit(cross(axis, Math.abs(axis[1]) > 0.85 ? [1, 0, 0] : up));
    const w = cross(l, axis);
    for (let j = 0; j <= sides; j++) {
      const theta = (tau * j) / sides;
      const n = add(add([0, 0, 0], l, Math.cos(theta)), w, Math.sin(theta));
      const i = this.vertex(add(a, n, r), n, j / sides, 0, color, 0.74);
      this.vertex(add(b, n, top), n, j / sides, 1, color);
      if (j) this.quad(i - 2, i - 1, i, i + 1);
    }
  }
  finish(): MeshData {
    return { vertices: new Float32Array(this.points), indices: new Uint32Array(this.elements) };
  }
}
