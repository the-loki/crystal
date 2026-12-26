import {
  box,
  cylinder,
  type MeshData,
  type MeshPart,
  roundedBox,
  torus,
  transform,
  tube,
} from "@crystal/geometry";
import type { Vec3 } from "@crystal/renderer";

export const lagoonSite: Vec3 = [4500, 8, 2800];
export const tau = 2 * Math.PI;
export const ivory: Vec3 = [0.83, 0.76, 0.58];
export const chalk: Vec3 = [0.88, 0.9, 0.84];
export const vermilion: Vec3 = [0.92, 0.101, 0.026];
export const ochre: Vec3 = [0.94, 0.4, 0.065];
export const carbon: Vec3 = [0.032, 0.046, 0.052];
export const tide: Vec3 = [0.013, 0.23, 0.22];
export const steel: Vec3 = [0.18, 0.24, 0.25];
export const copper: Vec3 = [0.81, 0.38, 0.14];
export const glass: Vec3 = [0.018, 0.084, 0.115];
export const cyan: Vec3 = [0.067, 0.88, 0.95];
export const white: Vec3 = [1, 1, 1];
export const origin: Vec3 = [0, 0, 0];

export function pose([x, y, z]: Vec3 = origin, yaw = 0) {
  return transform([x + lagoonSite[0], y, z + lagoonSite[2]], [0, yaw, 0]);
}

export function path(segments: number, position: (t: number) => Vec3) {
  return Array.from({ length: segments + 1 }, (_, i) => position(i / segments));
}

export const finishes = {
  enamel: 1501,
  alloy: 1502,
  visor: 1503,
  lamp: 1504,
  dial: 1505,
  brine: 1506,
  salt: 1507,
  belt: 1508,
  sign: 1509,
  grate: 1510,
} as const;
export type Finish = keyof typeof finishes;

const cube = box();

export class Parts {
  readonly sections = new Map<Finish, MeshPart[]>();
  add(
    finish: Finish,
    mesh: MeshData,
    color: Vec3 = white,
    at: Vec3 = origin,
    rotation: Vec3 = origin,
    size: number | Vec3 = 1,
  ) {
    let pieces = this.sections.get(finish);
    if (!pieces) {
      pieces = [];
      this.sections.set(finish, pieces);
    }
    pieces.push({ mesh, color, model: transform(at, rotation, size) });
  }

  block(
    at: Vec3,
    size: Vec3,
    color: Vec3,
    finish: Finish = "enamel",
    rotation: Vec3 = origin,
    bevel = 0,
  ) {
    if (bevel) this.add(finish, roundedBox(size, bevel, 1), color, at, rotation);
    else this.add(finish, cube, color, at, rotation, size);
  }

  drum(
    at: Vec3,
    radius: number,
    height: number,
    color: Vec3,
    finish: Finish = "enamel",
    top = radius,
    sides = 32,
  ) {
    this.add(finish, cylinder(radius, top, height, sides), color, at);
  }

  ring(
    at: Vec3,
    radius: number,
    tubeRadius: number,
    color: Vec3,
    finish: Finish = "alloy",
    rotation: Vec3 = origin,
  ) {
    this.add(
      finish,
      torus(radius, tubeRadius, Math.min(112, Math.ceil(20 + radius * 3)), 8),
      color,
      at,
      rotation,
    );
  }

  line(points: Vec3[], radius: number, color: Vec3, finish: Finish = "alloy", sides = 6) {
    this.add(finish, tube(points, radius, sides), color);
  }
}

export type Place = (id: string, parts: Parts, models: Float32Array[], moving?: boolean) => void;
export type Animate = (time: number, active: number) => void;
