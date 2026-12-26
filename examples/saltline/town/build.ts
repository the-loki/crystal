import type { MeshData, Vec3 } from "@crystal/renderer";

export const tag = {
  plaster: 0,
  stone: 1,
  paving: 2,
  roof: 3,
  glass: 4,
  blind: 5,
  iron: 6,
  wood: 7,
  stripes: 8,
  gold: 9,
  sign: 10,
  leaf: 11,
  window: 12,
  dark: 13,
  clock: 14,
  flower: 15,
  copper: 16,
  marble: 17,
  studio: 18,
  menu: 19,
  shade: 20,
  water: 21,
  marquee: 22,
  bill: 23,
  velvet: 24,
  cinemaSign: 25,
  foyer: 26,
};
export const ivory: Vec3 = [0.815, 0.721, 0.549];
export const white: Vec3 = [0.947, 0.885, 0.718];
export const stone: Vec3 = [0.443, 0.363, 0.26];
export const iron: Vec3 = [0.033, 0.047, 0.044];
export const bronze: Vec3 = [0.672, 0.401, 0.097];
export const dark: Vec3 = [0.018, 0.014, 0.012];
export const glass: Vec3 = [0.061, 0.107, 0.129];
export const terra: Vec3 = [0.482, 0.118, 0.047];
export const green: Vec3 = [0.073, 0.162, 0.04];
export const wood: Vec3 = [0.122, 0.055, 0.021];
export const tau = Math.PI * 2;

export function shade(c: Vec3, n: number): Vec3 {
  return [c[0] * n, c[1] * n, c[2] * n];
}
export function plus(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function difference(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function normal(d: Vec3): Vec3 {
  const n = Math.hypot(...d);
  return n > 1e-8 ? shade(d, 1 / n) : [0, 1, 0];
}

export type Level = 0 | 1 | 2;
export class Build {
  readonly level: Level;
  private readonly v: number[] = [];
  private readonly t: number[] = [];
  private c = 1;
  private s = 0;
  private x = 0;
  private z = 0;
  constructor(level: Level) {
    this.level = level;
  }
  get near() {
    return this.level === 0;
  }
  get far() {
    return this.level === 2;
  }

  facing(yaw: number, x: number, z: number, fn: () => void) {
    this.s = Math.sin(yaw);
    this.c = Math.cos(yaw);
    this.x = x;
    this.z = z;
    fn();
    this.c = 1;
    this.s = this.x = this.z = 0;
  }
  private point(
    [x, y, z]: Vec3,
    n: Vec3,
    color: Vec3,
    kind: number,
    u: number,
    v: number,
    slot: number,
  ) {
    const sign = slot >= 0;
    const a = sign ? 0.52 + u * 0.46 : 0.035 + u * 0.43;
    const b = sign ? (slot + 0.05 + 0.9 * (1 - v)) / 12 : 0.02 + v * 0.96;
    this.v.push(
      x * this.c + z * this.s + this.x,
      y,
      z * this.c - x * this.s + this.z,
      n[0] * this.c + n[2] * this.s,
      n[1],
      n[2] * this.c - n[0] * this.s,
      kind + a,
      b,
      ...color,
      kind === tag.dark ? 0.43 : 1,
    );
  }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Vec3, kind: number, slot = -1) {
    const n = normal(cross(difference(b, a), difference(c, a)));
    const i = this.v.length / 12;
    this.point(a, n, color, kind, 0, 0, slot);
    this.point(b, n, color, kind, 1, 0, slot);
    this.point(c, n, color, kind, 0, 1, slot);
    this.point(d, n, color, kind, 1, 1, slot);
    this.t.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    color: Vec3,
    kind: number,
    slot = -1,
  ) {
    const l = x - w * 0.5,
      r = x + w * 0.5,
      b = y - h * 0.5,
      t = y + h * 0.5;
    this.quad([l, b, z], [r, b, z], [l, t, z], [r, t, z], color, kind, slot);
  }
  block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: Vec3,
    kind: number,
  ) {
    const l = x - w * 0.5,
      r = x + w * 0.5,
      b = y - h * 0.5,
      t = y + h * 0.5,
      p = z - d * 0.5,
      q = z + d * 0.5;
    this.panel(x, y, q, w, h, color, kind);
    this.panel(x, y, p, -w, h, color, kind);
    this.quad([l, b, p], [l, b, q], [l, t, p], [l, t, q], color, kind);
    this.quad([r, b, q], [r, b, p], [r, t, q], [r, t, p], color, kind);
    this.quad([l, t, q], [r, t, q], [l, t, p], [r, t, p], color, kind);
    this.quad([l, b, p], [r, b, p], [l, b, q], [r, b, q], shade(color, 0.69), kind);
  }
  beam(a: Vec3, b: Vec3, width: number, color: Vec3, kind: number) {
    const n = normal(difference(b, a)),
      u = normal(cross(n, Math.abs(n[1]) > 0.86 ? [1, 0, 0] : [0, 1, 0]));
    const v = cross(n, u);
    const corners = [u, v, shade(u, -1), shade(v, -1)].map((e) => shade(e, width * 0.68));
    for (let i = 0; i < 4; i++) {
      const p = corners[i],
        q = corners[(i + 1) % 4];
      this.quad(plus(a, p), plus(a, q), plus(b, p), plus(b, q), color, kind);
    }
  }
  lathe(
    x: number,
    z: number,
    profile: readonly [number, number][],
    count: number,
    color: Vec3,
    kind: number,
  ) {
    const point = (i: number, [h, r]: [number, number]): Vec3 => [
      x + Math.sin((i * tau) / count) * r,
      h,
      z + Math.cos((i * tau) / count) * r,
    ];
    for (let i = 0; i < count; i++)
      for (let j = 1; j < profile.length; j++)
        this.quad(
          point(i, profile[j - 1]),
          point(i + 1, profile[j - 1]),
          point(i, profile[j]),
          point(i + 1, profile[j]),
          color,
          kind,
        );
  }
  arch(
    x: number,
    y: number,
    z: number,
    r: number,
    thickness: number,
    color: Vec3,
    kind: number,
    full = false,
    ratio = 1,
  ) {
    const span = full ? tau : Math.PI;
    const count = (this.near ? 12 : 7) * (full ? 2 : 1);
    const point = (a: number, d: number): Vec3 => [
      x + Math.cos(a) * d,
      y + ratio * Math.sin(a) * d,
      z,
    ];
    for (let i = 0; i < count; i++) {
      const a = (span * i) / count,
        b = (span * (i + 1)) / count;
      this.quad(
        point(a, r),
        point(a, r + thickness),
        point(b, r),
        point(b, r + thickness),
        color,
        kind,
      );
    }
  }
  finish(): MeshData {
    return { vertices: new Float32Array(this.v), indices: new Uint32Array(this.t) };
  }
}
