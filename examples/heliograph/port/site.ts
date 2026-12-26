import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, MeshData, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";

export const portSite = [2048, 512.32, 8480] as const;
export const signs = [-1, 1] as const;
export const local = (x: number, y: number, z: number): Vec3 => [
  portSite[0] + x,
  portSite[1] + y,
  portSite[2] + z,
];
export const mount = (x: number, y: number, z: number, yaw = 0) => ({
  model: transform(local(x, y, z), [0, yaw, 0]),
});

export type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
export type Height = (x: number, z: number) => number;
interface Model {
  range?: number;
  beyond?: number;
  variant?: number;
  moving?: boolean;
  shadow?: boolean;
}
interface Row {
  batch: Batch;
  range: number;
  beyond: number;
  triangles: number;
}
let serial = 0;

export function site(scope: ResourceScope, renderer: Factory, heightAt: Height) {
  const materials = new Map<number, Material>();
  const rows: Row[] = [];
  const batches: Batch[] = [];
  const id = ++serial;
  let bytes = 0,
    instances = 0,
    triangles = 0,
    released = false;
  scope.defer(() => {
    released = true;
    materials.clear();
    rows.length = batches.length = bytes = instances = triangles = 0;
  });
  function ground(x: number, z: number) {
    const y = heightAt(portSite[0] + x, portSite[2] + z);
    if (!Number.isFinite(y)) throw RangeError("Invalid port height");
    return y - portSite[1];
  }
  function add(data: MeshData, items: Instance[] = [mount(0, 0, 0)], options: Model = {}) {
    const { range = 12400, variant = 1600, moving = false, shadow = true } = options;
    let pbr = materials.get(variant);
    if (!pbr) {
      pbr = scope.own(renderer.createMaterial({ variant }));
      materials.set(variant, pbr);
    }
    const mesh = scope.own(renderer.createMesh(data));
    const batch: Batch = { mesh, pbr, surface: "custom", instances: items, castShadow: shadow };
    if (!moving) batch.revision = 0;
    else
      for (const [index, item] of items.entries())
        item.motionId = `port/${id}/${rows.length}/${index}`;
    rows.push({
      batch,
      range,
      beyond: options.beyond ?? -1,
      triangles: (items.length * data.indices.length) / 3,
    });
    bytes += data.vertices.byteLength + data.indices.byteLength;
  }
  function visible(distance: number) {
    if (released) throw Error("Port has been released");
    instances = triangles = batches.length = 0;
    for (const row of rows) {
      if (distance > row.range || distance <= row.beyond) continue;
      batches.push(row.batch);
      instances += row.batch.instances.length;
      triangles += row.triangles;
    }
    return batches;
  }
  function inspect() {
    return {
      meshes: rows.length,
      materials: materials.size,
      bytes,
      instances,
      triangles,
      batches: batches.length,
    };
  }
  return { add, ground, visible, inspect };
}
export type Port = ReturnType<typeof site>;
