import {
  box,
  type Color,
  type MeshData,
  type MeshPart,
  merge,
  multiply,
  type Paint,
  roundedBox,
  sphere,
  surface,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";
import type { Kind } from "./finishes.ts";

export type { Color, Vec3 };
export const dark: Color = [0.009, 0.012, 0.017];
export const ink: Color = [0.002, 0.003, 0.005, 0.38];
export const grey: Color = [0.09, 0.105, 0.13];
export const gold: Color = [0.92, 0.55, 0.16];
export const steel: Color = [0.63, 0.68, 0.73];
export const white: Color = [1, 1, 1];
export const half = Math.PI * 0.5,
  tau = Math.PI * 2;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function blend(a: Vec3, b: Vec3, t: number): Vec3 {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
export const sat = (t: number) => Math.min(1, Math.max(0, t));
export function smooth(a: number, b: number, v: number) {
  const t = sat((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export function path(n: number, fn: (t: number) => Vec3) {
  return Array.from({ length: n + 1 }, (_, i) => fn(i / n));
}

function cubic(a: number, b: number, c: number, d: number, t: number) {
  const p = (c - a) * 0.5,
    q = (d - b) * 0.5;
  return b + t * (p + t * (3 * (c - b) - 2 * p - q + t * (2 * (b - c) + p + q)));
}

export function curve(points: readonly Vec3[], samples = 6) {
  const n = points.length - 1;
  return path(n * samples, (t) => {
    const i = Math.min(n - 1, Math.floor(t * n)),
      u = t * n - i;
    const a = points[i - 1] ?? points[i],
      b = points[i],
      c = points[i + 1],
      d = points[i + 2] ?? c;
    return [
      cubic(a[0], b[0], c[0], d[0], u),
      cubic(a[1], b[1], c[1], d[1], u),
      cubic(a[2], b[2], c[2], d[2], u),
    ];
  });
}

export const carRestHeight = 1.0033;
const reflection = transform([0, 0, 0], [0, 0, 0], [-1, 1, 1]);
type Surface = (u: number, v: number) => Vec3;

export class Kit {
  readonly hero: boolean;
  private pair = false;
  private parts = new Map<Kind, MeshPart[]>();
  constructor(hero: boolean) {
    this.hero = hero;
  }
  both(fn: () => void) {
    this.pair = true;
    fn();
    this.pair = false;
  }
  detail(n: number, reduced = Math.max(1, Math.ceil(n / 3))) {
    return this.hero ? n : reduced;
  }
  add(kind: Kind, mesh: MeshData, model = transform(), color: Color = white, mirror = this.pair) {
    if (!this.hero) {
      if (kind === "gold") kind = "metal";
      if (kind === "trim") kind = "carbon";
      if (kind === "brake") kind = "rim";
    }
    const parts = this.parts.get(kind) ?? [];
    if (!parts.length) this.parts.set(kind, parts);
    parts.push({ mesh, model, color });
    if (mirror) parts.push({ mesh, model: multiply(reflection, model), color });
  }
  block(kind: Kind, pos: Vec3, size: Vec3, color: Color = white, r = 0, angle: Vec3 = [0, 0, 0]) {
    const mesh =
      r && this.hero ? roundedBox(size, Math.min(r, ...size.map((s) => s * 0.48)), 1) : box(size);
    this.add(kind, mesh, transform(pos, angle), color);
  }
  oval(kind: Kind, pos: Vec3, size: Vec3, color: Color = white, angle: Vec3 = [0, 0, 0]) {
    this.add(
      kind,
      sphere(1, this.detail(28, 12), this.detail(14, 6)),
      transform(pos, angle, size),
      color,
    );
  }
  line(kind: Kind, points: readonly Vec3[], radius: number, color: Color = white, sides = 8) {
    const path =
      this.hero || points.length < 14
        ? points
        : points.filter((_, i) => !(i % 2) || i === points.length - 1);
    // One continuous tube across the centerline avoids mirrored end caps.
    const joined = this.pair && path[0][0] === 0;
    const fullPath = joined
      ? [
          ...path
            .slice(1)
            .reverse()
            .map(([x, y, z]): Vec3 => [-x, y, z]),
          ...path,
        ]
      : path;
    this.add(
      kind,
      tube(fullPath, radius, this.detail(sides, 4)),
      transform(),
      color,
      this.pair && !joined,
    );
  }
  // Label the livery panels in UV space. Both halves use metre coordinates so
  // the grille and door seams stay aligned on the coarse and detailed models.
  painted(panel: "top" | "flank", u: number, v: number, fn: Surface) {
    const mesh = surface(this.detail(u), this.detail(v), fn);
    const vertices = mesh.vertices;
    for (let i = 0; i < vertices.length; i += 12) {
      vertices[i + 6] = vertices[i + 2] + (this.hero ? 5 : 12);
      vertices[i + 7] = panel === "top" ? 8 + vertices[i] : 4 + vertices[i + 1];
    }
    this.add("paint", mesh);
  }
  patch(kind: Kind, u: number, v: number, fn: Surface, color: Paint = white) {
    this.add(kind, surface(this.detail(u), this.detail(v), fn, color));
  }
  strip(kind: Kind, a: readonly Vec3[], b: readonly Vec3[], color: Color = white) {
    this.add(
      kind,
      surface(a.length - 1, 1, (u, v) => (v ? b : a)[Math.round(u * (a.length - 1))], color),
    );
  }
  *build() {
    for (const [kind, parts] of this.parts) {
      const data = merge(parts);
      parts.length = 0;
      yield { kind, data };
    }
  }
}
