import {
  box,
  cylinder,
  type MeshData,
  multiply,
  type Quat,
  sphere,
  transform,
  type Vec3,
} from "@crystal/geometry";
import type { Batch, Instance, Renderer, SurfaceKind } from "@crystal/renderer";

export type { MeshData, Vec3 };
export const zero: Vec3 = [0, 0, 0];
export const white: Vec3 = [1, 1, 1];
export const brick = box();
export const ball = sphere(1, 10, 7);
export const pole = cylinder(1, 1, 1, 10);
export const tau = 2 * Math.PI;

type Shape = MeshData & { occluder?: boolean };
export function occluder(mesh: MeshData): Shape {
  return { ...mesh, occluder: true };
}

interface Group {
  mesh: Shape;
  surface: SurfaceKind;
  instances: Instance[];
}
type Slots = Map<MeshData, Map<SurfaceKind, Group>>;

export class Model {
  #slots: Slots;
  #matrix: Float32Array;
  constructor(slots: Slots = new Map(), matrix: Float32Array = transform()) {
    this.#slots = slots;
    this.#matrix = matrix;
  }
  group(at: Vec3, yaw = 0, scale = 1) {
    return new Model(this.#slots, multiply(this.#matrix, transform(at, [0, yaw, 0], scale)));
  }
  place(
    mesh: Shape,
    at: Vec3,
    size: number | Vec3 = 1,
    tint: Vec3 = white,
    surface: SurfaceKind = "solid",
    rotation: Vec3 | Quat = zero,
    glow = 0,
  ) {
    let layers = this.#slots.get(mesh);
    if (!layers) {
      layers = new Map();
      this.#slots.set(mesh, layers);
    }
    let group = layers.get(surface);
    if (!group) {
      group = { mesh, surface, instances: [] };
      layers.set(surface, group);
    }
    const model = multiply(this.#matrix, transform(at, rotation, size));
    group.instances.push({ model, tint, emissive: glow });
  }
  block(
    at: Vec3,
    size: Vec3,
    color: Vec3,
    surface: SurfaceKind = "wood",
    rotation: Vec3 = zero,
    glow = 0,
  ) {
    this.place(brick, at, size, color, surface, rotation, glow);
  }
  beam(
    a: Vec3,
    b: Vec3,
    width: number,
    tint: Vec3,
    surface: SurfaceKind = "wood",
    mesh: MeshData = pole,
  ) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const length = Math.hypot(x, y, z);
    const rotation: Quat = length + y < 1e-6 ? [1, 0, 0, 0] : [z, 0, -x, length + y];
    const center: Vec3 = [a[0] + x / 2, a[1] + y / 2, a[2] + z / 2];
    this.place(mesh, center, [width, length, width], tint, surface, rotation);
  }
  batches(): Group[] {
    return Array.from(this.#slots.values()).flatMap((layers) => [...layers.values()]);
  }
  upload(renderer: Renderer): Batch[] {
    return this.batches().map(({ mesh, instances, surface }) => ({
      occluder: mesh.occluder ?? false,
      mesh: renderer.createMesh(mesh),
      instances,
      surface,
      revision: 0,
    }));
  }
}
