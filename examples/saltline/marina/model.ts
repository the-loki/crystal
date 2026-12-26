import {
  box,
  type Color,
  cylinder,
  type MeshData,
  type MeshPart,
  merge,
  roundedBox,
  sphere,
  surface,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";

export type { Color, Vec3 };
export const half = Math.PI * 0.5;
export const milk: Color = [0.913, 0.898, 0.846];
export const snow: Color = [0.99, 0.994, 0.984];
export const blue: Color = [0.016, 0.046, 0.089];
export const glass: Color = [0.019, 0.07, 0.108];
export const seal: Color = [0.011, 0.017, 0.023];
export const chrome: Color = [0.49, 0.564, 0.621];
export const wood: Color = [0.526, 0.27, 0.125];
export const orange: Color = [1, 0.126, 0.014];
export const gold: Color = [1, 0.574, 0.091];
export function path(n: number, fn: (v: number) => Vec3) {
  return Array.from({ length: n + 1 }, (_, k) => fn(k / n));
}
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const finishes = {
  enamel: 0,
  metal: 1,
  glass: 2,
  plank: 3,
  canvas: 4,
  light: 5,
  rubber: 6,
  aft: 7,
  main: 8,
  fore: 9,
};
type Kind = keyof typeof finishes;
const unit = box([1, 1, 1]),
  orb = sphere(1, 14, 7);

export class Model {
  private readonly parts: MeshPart[] = [];
  private readonly kinds: number[] = [];
  part(kind: Kind, color: Color, mesh: MeshData, model = transform()) {
    this.parts.push({ color, mesh, model });
    this.kinds.push(finishes[kind]);
  }
  block(kind: Kind, color: Color, p: Vec3, size: Vec3, r = 0, angle: Vec3 = [0, 0, 0]) {
    if (r)
      this.part(
        kind,
        color,
        roundedBox(size, Math.min(r, ...size.map((v) => v * 0.48)), 1),
        transform(p, angle),
      );
    else this.part(kind, color, unit, transform(p, angle, size));
  }
  oval(kind: Kind, color: Color, p: Vec3, size: Vec3) {
    this.part(kind, color, orb, transform(p, [0, 0, 0], size));
  }
  column(kind: Kind, color: Color, p: Vec3, h: number, r: number, sides = 10, top = r) {
    this.part(kind, color, cylinder(r, top, h, sides), transform(p));
  }
  line(kind: Kind, color: Color, points: readonly Vec3[], radius: number, n = 6) {
    this.part(kind, color, tube(points, radius, n));
  }
  skin(kind: Kind, color: Color, n: number, m: number, point: (u: number, v: number) => Vec3) {
    this.part(kind, color, surface(n, m, point));
  }
  mesh() {
    const mesh = merge(this.parts);
    // Each finish occupies its own U interval. V and the fractional local U remain available.
    let offset = 0;
    for (const [i, part] of this.parts.entries()) {
      const end = offset + part.mesh.vertices.length;
      for (; offset < end; offset += 12) mesh.vertices[offset + 6] += this.kinds[i] * 2;
    }
    return mesh;
  }
}
