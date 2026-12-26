import {
  bake,
  type Color,
  type MeshData,
  type MeshPart,
  merge,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";
import type { Kind } from "./finish.ts";

export type Bone = "body" | "side" | "tip" | "fan" | "nozzle" | "scanner" | "yoke" | "skid" | "arm";
export const ivory: Vec3 = [0.765, 0.725, 0.636];
export const vermilion: Vec3 = [0.974, 0.083, 0.019];
export const titanium: Vec3 = [0.158, 0.184, 0.201];
export const silver: Vec3 = [0.46, 0.493, 0.51];
export const carbon: Vec3 = [0.024, 0.031, 0.039];
export const black: Vec3 = [0.005, 0.008, 0.012];
export const cobalt: Vec3 = [0.006, 0.042, 0.069];
export const amber: Vec3 = [1, 0.277, 0.018];
export const frost: Vec3 = [0.092, 0.792, 1];
export const tau = 2 * Math.PI;
export const half = 0.5 * Math.PI;
export const mix = (a: number, b: number, t: number) => a + t * (b - a);
export const saturate = (x: number) => Math.max(0, Math.min(1, x));
export function ease(lo: number, hi: number, x: number) {
  const t = saturate((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}

export function path(steps: number, point: (t: number) => Vec3) {
  return Array.from({ length: steps + 1 }, (_, i) => point(i / steps));
}

// Uniform Catmull-Rom, interpolating the stations of a cross-section.
export function spline(stations: readonly (readonly number[])[], u: number, loop = false) {
  const n = stations.length - Number(!loop);
  const index = Math.min(n - 1, Math.floor(u * n)),
    t = u * n - index;
  const at = (i: number) => stations[loop ? (i + n) % n : Math.min(n, Math.max(0, i))];
  const a = at(index - 1),
    b = at(index),
    c = at(index + 1),
    d = at(index + 2);
  return b.map((x, i) => {
    const p = (c[i] - a[i]) * 0.5,
      q = (d[i] - x) * 0.5;
    return x + t * (p + t * (3 * (c[i] - x) - 2 * p - q + t * (2 * (x - c[i]) + p + q)));
  });
}

export class Kit {
  readonly bone: Bone;
  private parts = new Map<Kind, MeshPart[]>();
  constructor(bone: Bone) {
    this.bone = bone;
  }
  add(kind: Kind, mesh: MeshData, color: Color, model: Float32Array = transform()) {
    const parts = this.parts.get(kind) ?? [];
    if (!parts.length) this.parts.set(kind, parts);
    parts.push({ mesh, model, color });
  }
  line(kind: Kind, points: Vec3[], radius: number, color: Color, sides = 7) {
    this.add(kind, tube(points, radius, sides), color);
  }
  *build() {
    for (const [kind, parts] of this.parts) {
      const data = merge(parts);
      parts.length = 0;
      if (this.bone === "side" && (kind === "wing" || kind === "fin")) {
        const mirror = bake(data, transform([0, 0, 0], [0, 0, 0], [-1, 1, 1]));
        for (let i = 6; i < mirror.vertices.length; i += 12) mirror.vertices[i] *= -1;
        yield { bone: "body" as const, kind, data: merge([{ mesh: data }, { mesh: mirror }]) };
      } else yield { bone: this.bone, kind, data };
    }
  }
}
