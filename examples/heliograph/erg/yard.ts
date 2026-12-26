import { type Color, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";

export const ergSite = [11712, 132, 12544] as const;
export const stationRange = 6200,
  horizon = 21400;
export const sides = [-1, 1] as const;
export const saffron: Color = [0.997, 0.383, 0.025];
export const vermilion: Color = [0.791, 0.065, 0.011];
export const bronze: Color = [0.591, 0.269, 0.065, 0.8];
export const mint: Color = [0.094, 0.429, 0.37];
export const teal: Color = [0.012, 0.115, 0.139];
export const carbon: Color = [0.013, 0.034, 0.051, 0.8];
export const linen: Color = [0.974, 0.841, 0.544];
export const ice: Color = [0.031, 0.927, 0.933, 0.5];
export const ember: Color = [1, 0.231, 0.01, 0.5];

export function world(x: number, y: number, z: number): Vec3 {
  return [ergSite[0] + x, ergSite[1] + y, ergSite[2] + z];
}
export function mount(x = 0, y = 0, z = 0, yaw = 0, scale = 1) {
  return { model: transform(world(x, y, z), [0, yaw, 0], scale) };
}
// Advance the culling anchor even when distant poses can skip terrain sampling.
export function inRange(
  eye: Vec3,
  anchor: Float32Array,
  course: { x: number; z: number },
  range: number,
) {
  anchor[12] = ergSite[0] + course.x;
  anchor[14] = ergSite[2] + course.z;
  return (anchor[12] - eye[0]) ** 2 + (anchor[14] - eye[2]) ** 2 < range * range;
}

export type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
interface Options {
  variant?: number;
  motion?: string;
  transparent?: boolean;
  shadow?: boolean;
  range?: number;
  beyond?: number;
  anchor?: Float32Array;
  shadowRange?: number;
}
interface Row {
  batch: Batch;
  limit: number;
  start: number;
  triangles: number;
  anchor?: Float32Array;
  shadowRange?: number;
}

let serial = 0;
export function yard(scope: ResourceScope, renderer: Factory, heightAt: HeightAt) {
  const rows: Row[] = [],
    visible: Batch[] = [];
  const palette = new Map<number, Material>();
  const id = ++serial;
  const uploads = new WeakMap<MeshData, Mesh>();
  let meshes = 0;
  let bytes = 0,
    instances = 0,
    triangles = 0;
  scope.defer(() => {
    meshes = rows.length = visible.length = bytes = instances = triangles = 0;
    palette.clear();
  });
  function ground(x: number, z: number) {
    const y = heightAt(x + ergSite[0], z + ergSite[2]);
    if (!Number.isFinite(y)) throw RangeError("Invalid dune height");
    return y - ergSite[1];
  }
  function add(data: MeshData, items: Instance[] = [mount()], options: Options = {}) {
    const {
      variant = 1950,
      motion,
      transparent = false,
      range = stationRange,
      beyond = 0,
      shadow = !motion && !transparent,
      anchor,
    } = options;
    let pbr = palette.get(variant);
    if (!pbr) {
      pbr = scope.own(renderer.createMaterial({ variant }));
      palette.set(variant, pbr);
    }
    let mesh = uploads.get(data);
    if (!mesh) {
      mesh = scope.own(renderer.createMesh(data));
      uploads.set(data, mesh);
      bytes += data.vertices.byteLength + data.indices.byteLength;
      meshes++;
    }
    const batch: Batch = {
      mesh,
      pbr,
      surface: "custom",
      instances: items,
      castShadow: shadow,
      transparent,
    };
    if (motion)
      for (const [i, item] of items.entries())
        item.motionId = `erg/${id}/${motion}/${rows.length}/${i}`;
    else batch.revision = 0;
    rows.push({
      batch,
      limit: range * range,
      start: beyond * beyond,
      triangles: (items.length * data.indices.length) / 3,
      ...(anchor && { anchor }),
      ...(options.shadowRange && { shadowRange: options.shadowRange ** 2 }),
    });
  }
  function select(eye: Vec3, distance: number) {
    visible.length = instances = triangles = 0;
    if (distance >= horizon) return visible;
    for (const row of rows) {
      const m = row.anchor;
      const d = m
        ? (m[12] - eye[0]) ** 2 + (m[13] - eye[1]) ** 2 + (m[14] - eye[2]) ** 2
        : distance ** 2;
      if (d >= row.limit || d < row.start) continue;
      if (row.shadowRange) row.batch.castShadow = d < row.shadowRange;
      visible.push(row.batch);
      triangles += row.triangles;
      instances += row.batch.instances.length;
    }
    return visible;
  }
  function inspect() {
    return {
      meshes,
      materials: palette.size,
      bytes,
      batches: visible.length,
      triangles,
      instances,
    };
  }
  return { ground, add, select, inspect };
}
export type Yard = ReturnType<typeof yard>;
