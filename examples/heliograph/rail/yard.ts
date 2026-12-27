import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, MeshData, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";
import { panelUV } from "./panels.ts";

export type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
type Row = Batch & { instances: Instance[] };
interface Options {
  kind?: number;
  range?: number;
  from?: number;
  center?: Vec3;
  moving?: boolean;
  shadow?: boolean;
}
interface Group {
  items: Instance[];
  row: Row;
  start: number;
  end: number;
  cost: number;
  center?: Vec3;
}

function update(group: Group, eye: Vec3) {
  const { items, row, start, end, center } = group;
  let count = 0,
    changed = false;
  for (const item of items) {
    const m = item.model;
    const x = (center?.[0] ?? m[12]) - eye[0];
    const y = (center?.[1] ?? m[13]) - eye[1];
    const z = (center?.[2] ?? m[14]) - eye[2];
    const d = x * x + y * y + z * z;
    if (d < start || d >= end) continue;
    if (row.instances[count] !== item) {
      row.instances[count] = item;
      changed = true;
    }
    count++;
  }
  if (row.revision !== undefined && (changed || row.instances.length !== count)) row.revision++;
  row.instances.length = count;
  return count;
}

export function yard(scope: ResourceScope, renderer: Factory, heightAt: HeightAt) {
  const groups: Group[] = [],
    layers: Batch[] = [];
  const paints = new Map<number, Material>();
  let bytes = 0,
    instances = 0,
    triangles = 0;
  scope.defer(() => {
    for (const { row } of groups) row.instances.length = 0;
    groups.length = layers.length = bytes = instances = triangles = 0;
    paints.clear();
  });
  function add(data: MeshData, items: Instance[] = [{ model: transform() }], opts: Options = {}) {
    const { kind = 2200, range = 15800, from = 0, moving = false, shadow = true, center } = opts;
    let pbr = paints.get(kind);
    if (!pbr) {
      pbr = scope.own(renderer.createMaterial({ variant: kind }));
      paints.set(kind, pbr);
    }
    if (kind !== 2231 && kind >= 2210 && kind < 2250) panelUV(data, kind);
    const mesh = scope.own(renderer.createMesh(data));
    const row: Row = { mesh, pbr, surface: "custom", instances: [], castShadow: shadow };
    if (!moving) row.revision = 0;
    bytes += data.vertices.byteLength + data.indices.byteLength;
    groups.push({
      items,
      row,
      start: from * from,
      end: range * range,
      cost: data.indices.length / 3,
      ...(center && { center }),
    });
  }
  function reset(): readonly Batch[] {
    layers.length = instances = triangles = 0;
    return layers;
  }
  function select(eye: Vec3): readonly Batch[] {
    reset();
    for (const group of groups) {
      const n = update(group, eye);
      if (!n) continue;
      layers.push(group.row);
      instances += n;
      triangles += group.cost * n;
    }
    return layers;
  }
  function inspect() {
    return {
      meshes: groups.length,
      materials: paints.size,
      bytes,
      batches: layers.length,
      instances,
      triangles,
    };
  }
  return { heightAt, add, select, inspect, reset };
}
export type Yard = ReturnType<typeof yard>;
