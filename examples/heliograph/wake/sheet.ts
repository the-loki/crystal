import type { Vec3 } from "@crystal/geometry";

export const maxQuads = 256;
export const kind = {
  flame: 1,
  halo: 2,
  vapor: 3,
  dust: 4,
  spray: 5,
  ripple: 6,
  scan: 7,
  rotor: 8,
} as const;
export interface Ground {
  heightAt: HeightAt;
  levelAt: HeightAt;
}
export type HeightAt = (x: number, z: number) => number;
export type Edge = { center: Vec3; span: Vec3; v: number; energy: number };

export function plus(a: Vec3, b: Vec3, k = 1): Vec3 {
  return [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
}
export function delta(a: Vec3, b: Vec3): Vec3 {
  return plus(a, b, -1);
}
export function interpolate(a: Vec3, b: Vec3, f: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}
export function scale(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}
export function unit(a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 {
  const l = Math.hypot(...a);
  return l > 1e-6 ? scale(a, 1 / l) : fallback;
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function ramp(lo: number, hi: number, value: number) {
  const x = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  return x * x * (3 - 2 * x);
}

// Group translucent effects into one ordered indexed draw. Vertex positions are
// relative to a shared anchor so empty slots collapse to a point inside the bounds.
export class Sheet {
  readonly capacity: number;
  vertices: Float32Array<ArrayBuffer>;
  constructor(capacity = maxQuads) {
    if (!Number.isSafeInteger(capacity) || capacity < 1)
      throw RangeError("Invalid ribbon capacity");
    this.capacity = capacity;
    this.vertices = new Float32Array(capacity * 48);
  }
  center: Vec3 = [0, 0, 0];
  count = 0;
  fade = 1;
  layout() {
    const indices = new Uint32Array(this.capacity * 6);
    for (let i = 0; i < this.capacity; i++) {
      const a = i * 4;
      indices.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], i * 6);
    }
    return { indices, vertices: this.vertices };
  }
  begin(center: Vec3, fade: number) {
    this.fade = fade;
    this.center = center;
    this.vertices.fill(0, 0, this.count * 48);
    this.count = 0;
  }
  edge(e: Edge, offset: number, style: number, seed: number, detail: number) {
    const p = this.vertices;
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 3; i++) p[offset + i] = e.center[i] - this.center[i] + sign * e.span[i];
      p[offset + 4] = 1;
      p[offset + 6] = sign;
      p[offset + 7] = e.v;
      p[offset + 8] = e.energy * this.fade;
      p[offset + 9] = seed;
      p[offset + 10] = style;
      p[offset + 11] = detail;
      offset += 12;
    }
  }
  strip(a: Edge, b: Edge, style: number, seed = 0, detail = 0) {
    if (this.count >= this.capacity) throw RangeError("Ribbon capacity exceeded");
    const offset = this.count++ * 48;
    this.edge(a, offset, style, seed, detail);
    this.edge(b, offset + 24, style, seed, detail);
  }
  card(at: Vec3, span: Vec3, up: Vec3, energy: number, style: number, seed = 0, detail = 0) {
    this.strip(
      { center: delta(at, up), span, v: -1, energy },
      { center: plus(at, up), span, v: 1, energy },
      style,
      seed,
      detail,
    );
  }
}

export function counters() {
  return { jets: 0, vapor: 0, dust: 0, spray: 0, ripples: 0, scan: 0, quads: 0, dropped: 0 };
}
export type Counts = ReturnType<typeof counters>;
