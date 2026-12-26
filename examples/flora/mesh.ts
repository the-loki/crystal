import type { MeshData, Vec3 } from "@crystal/renderer";

export const species = [
  "cypress",
  "pine",
  "palm",
  "shrub",
  "lavender",
  "grass",
  "banyan",
  "fern",
  "ivy",
  "moss",
] as const;
export type Species = (typeof species)[number];
export type Level = 0 | 1 | 2;
export const tile = {
  wood: 0,
  pine: 1,
  cypress: 2,
  fig: 3,
  palm: 4,
  shrub: 5,
  leaf: 6,
  ivy: 7,
  lavender: 8,
  grass: 9,
  fern: 10,
  moss: 11,
  sprig: 12,
  cluster: 13,
  figLeaf: 14,
  solid: 15,
};
export const turn = Math.PI * 2;
export const gold = 2.39996323;
export const up: Vec3 = [0, 1, 0];
export const zero: Vec3 = [0, 0, 0];
export function random(seed: number) {
  let state = seed | 0;
  return (low = 0, high = 1) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return low + (state / 4294967296) * (high - low);
  };
}
export function polar(a: number, r = 1, h = 0): Vec3 {
  return [Math.cos(a) * r, h, Math.sin(a) * r];
}
export function add(a: Vec3, b: Vec3, t = 1): Vec3 {
  return [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
}
export function scale(a: Vec3, t: number): Vec3 {
  return [a[0] * t, a[1] * t, a[2] * t];
}
export function blend(a: Vec3, b: Vec3, t: number): Vec3 {
  return add(scale(a, 1 - t), b, t);
}
export function unit(a: Vec3): Vec3 {
  const d = Math.hypot(a[0], a[1], a[2]);
  return d > 1e-9 ? scale(a, 1 / d) : up;
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export class Model {
  private readonly vertices: number[] = [];
  private readonly indices: number[] = [];
  readonly level: Level;
  readonly seed: number;
  readonly mapped: boolean;
  constructor(level: Level, seed: number, mapped: boolean) {
    this.level = level;
    this.seed = seed;
    this.mapped = mapped;
  }
  count(near: number, mid: number, far: number) {
    return this.level === 0 ? near : this.level === 1 ? mid : far;
  }
  point(p: Vec3, n: Vec3, c: Vec3, ao: number, k: number, u: number, v: number) {
    const id = this.vertices.length / 12;
    this.vertices.push(
      ...p,
      ...unit(n),
      ((k % 4) + 0.04 + 0.92 * u) * 0.25,
      (Math.floor(k / 4) + 0.96 - 0.92 * v) * 0.25,
      ...c,
      ao,
    );
    return id;
  }
  quad(i: number, j: number, k: number, l: number) {
    this.indices.push(i, j, k, k, j, l);
  }
  // A raised midrib keeps a narrow leaflet visible when viewed edge-on.
  strip(
    tile: number,
    tint: Vec3,
    steps: number,
    sample: (t: number) => { p: Vec3; side: Vec3; n: Vec3; ao: number; light?: number },
    crease = 0,
  ) {
    const stride = crease ? 3 : 2;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const { p, side, n, ao, light = 1 } = sample(t);
      const color = scale(tint, light);
      const normal = unit(side);
      const a = this.point(add(p, side, -1), add(n, normal, -0.18), color, ao, tile, 0, t);
      if (crease) this.point(add(p, n, crease * Math.hypot(...side)), n, color, ao, tile, 0.5, t);
      this.point(add(p, side), add(n, normal, 0.18), color, ao, tile, 1, t);
      if (i)
        for (let j = a; j < a + stride - 1; j++) this.quad(j - stride, j - stride + 1, j, j + 1);
    }
  }
  finish(kind: Species): MeshData {
    const vertices = new Float32Array(this.vertices);
    let reach = 0;
    const direction = kind === "ivy" ? -1 : 1;
    for (let i = 1; i < vertices.length; i += 12) reach = Math.max(reach, direction * vertices[i]);
    if (!reach) throw Error("Empty plant");
    for (let i = 0; i < vertices.length; i += 12)
      for (let j = i; j < i + 3; j++) vertices[j] /= reach;
    return { vertices, indices: new Uint32Array(this.indices) };
  }
}

export function stem(
  m: Model,
  path: readonly Vec3[],
  radii: number[],
  sides: number,
  color: Vec3,
  flute = 0,
) {
  let axis: Vec3 = [1, 0, 0];
  // Keep bark UV gradients proportional to branch size, including tiny stems.
  const span = Math.min(1, Math.hypot(...add(path[path.length - 1], path[0], -1)));
  const girth = Math.min(1, radii[0] / 0.02);
  for (let i = 0; i < path.length; i++) {
    const direction = unit(
      add(path[Math.min(path.length - 1, i + 1)], path[Math.max(i - 1, 0)], -1),
    );
    if (!i && Math.abs(direction[0]) > 0.82) axis = [0, 0, 1];
    const binormal = unit(cross(direction, axis));
    axis = unit(cross(binormal, direction));
    const v = i / (path.length - 1);
    for (let j = 0; j <= sides; j++) {
      const a = (turn * j) / sides;
      const ridge = Math.cos(a * 5 - v * 2) * 0.66 + Math.cos(a * 9 + v * 3) * 0.34;
      const radial = add(scale(axis, Math.cos(a)), binormal, Math.sin(a));
      const p = add(path[i], radial, radii[i] * (1 + flute * ridge));
      const ao = Math.min(1, 0.65 + Math.max(0, p[1]) * 1.35);
      const id = m.point(
        p,
        radial,
        scale(color, 0.83 + 0.13 * ridge + 0.12 * v),
        ao,
        tile.wood,
        0.5 + (j / sides - 0.5) * girth,
        0.5 + (v - 0.5) * span,
      );
      if (i && j) m.quad(id - sides - 2, id - sides - 1, id - 1, id);
    }
  }
}

export function spray(
  m: Model,
  start: Vec3,
  end: Vec3,
  side: Vec3,
  normal: Vec3,
  tint: Vec3,
  k: number,
  light = 0.9,
  curve = 0,
) {
  const steps = m.mapped ? (curve !== 0 ? m.count(3, 2, 1) : 1) : m.count(4, 2, 2);
  m.strip(k, tint, steps, (t) => {
    const f = m.mapped ? 1 : Math.sin(Math.PI * t) * 0.75 + 0.06;
    return {
      p: add(blend(start, end, t), normal, 4 * curve * t * (1 - t)),
      side: scale(side, f),
      n: add(normal, unit(add(end, start, -1)), 0.35 * t),
      ao: Math.min(1, light * (0.62 + t * 0.5)),
      light: 0.57 + 0.53 * t,
    };
  });
}
