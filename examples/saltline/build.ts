import { box, cylinder, type MeshData, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, MaterialOptions, Mesh, Renderer } from "@crystal/renderer";
import { offset, road } from "./road.ts";

export function mount(
  distance: number,
  lane: number,
  height: number,
  size: Vec3 | number = 1,
  turn = 0,
) {
  const r = road(distance),
    yaw = r.yaw + turn;
  const vector = typeof size === "number" ? [size, size, size] : size;
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  const mat = transform(offset(r, lane, height), [0, yaw, 0], size);
  const bank = r.bank * Math.cos(turn) - r.grade * Math.sin(turn);
  const grade = r.grade * Math.cos(turn) + r.bank * Math.sin(turn);
  mat[1] = bank * vector[0];
  mat[9] = grade * vector[2];
  mat[4] = -(c * bank + s * grade) * vector[1];
  mat[6] = (s * bank - c * grade) * vector[1];
  return mat;
}

export function bridgeSpan(a: Vec3, b: Vec3, width: number, depth = width) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2];
  const length = Math.hypot(x, y, z);
  if (!length) throw RangeError("Zero beam length");
  const horizontal = Math.hypot(x, z);
  const c = horizontal ? z / horizontal : 1,
    s = horizontal ? x / horizontal : 0;
  return new Float32Array([
    c * width,
    0,
    -s * width,
    0,
    x,
    y,
    z,
    0,
    (s * y * depth) / length,
    (-horizontal * depth) / length,
    (c * y * depth) / length,
    0,
    a[0] + x * 0.5,
    a[1] + y * 0.5,
    a[2] + z * 0.5,
    1,
  ]);
}

export type Style = Omit<Batch, "mesh" | "instances" | "revision">;
type Parts = Instance[];
export class SetBuilder {
  readonly renderer: Renderer;
  readonly batches: Batch[] = [];
  private readonly geometry: Mesh[] = [];
  private readonly materials: Material[] = [];
  private triangles = 0;
  constructor(renderer: Renderer) {
    this.renderer = renderer;
  }
  material(options: MaterialOptions = {}) {
    const mat = this.renderer.createMaterial(options);
    this.materials.push(mat);
    return mat;
  }
  upload(mesh: MeshData) {
    const gpu = this.renderer.createMesh(mesh);
    this.geometry.push(gpu);
    this.triangles += mesh.indices.length / 3;
    return gpu;
  }
  group(mesh: Mesh | MeshData, style: Style = {}): Parts {
    const model = "vertices" in mesh ? this.upload(mesh) : mesh;
    const instances: Instance[] = [];
    this.batches.push({ ...style, mesh: model, instances, revision: 0 });
    return instances;
  }
  add(mesh: Mesh | MeshData, style: Style = {}, instance: Instance = { model: transform() }) {
    this.group(mesh, style).push(instance);
  }
  solids(style: Style = {}) {
    const cubes = this.group(box(), style);
    const rounds = this.group(cylinder(0.5, 0.5, 1, 12), style);
    function solid(
      model: Float32Array,
      tint: Vec3,
      roughness = 0.72,
      metallic = 0.05,
      emissive = 0,
    ) {
      cubes.push({ model, tint, roughness, metallic, emissive });
    }
    function bar(
      a: Vec3,
      b: Vec3,
      width: number,
      tint: Vec3,
      depth = width,
      roughness = 0.48,
      metallic = 0.35,
    ) {
      solid(bridgeSpan(a, b, width, depth), tint, roughness, metallic);
    }
    function pipe(a: Vec3, b: Vec3, width: number, tint: Vec3, roughness = 0.46, metallic = 0.45) {
      rounds.push({ model: bridgeSpan(a, b, width), tint, roughness, metallic });
    }
    return { solid, bar, pipe, cubes, rounds };
  }
  get stats() {
    return {
      triangles: this.triangles,
      batches: this.batches.length,
      instances: this.batches.reduce((sum, b) => sum + b.instances.length, 0),
    };
  }
  destroy() {
    for (const item of this.geometry) item.destroy();
    for (const item of this.materials) item.destroy();
    this.batches.length = this.geometry.length = this.materials.length = 0;
  }
}
