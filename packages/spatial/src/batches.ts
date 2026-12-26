import { component, type Entity, type Optional } from "@crystal/core";
import { multiply } from "@crystal/geometry";
import type { Batch, Instance, Mesh } from "@crystal/renderer";

type Binding = Omit<Batch, "instances" | "revision">;
type Finish = Omit<Instance, "model" | "motionId">;
export type Drawable = (Binding & Finish) | { batches: readonly Batch[] };
export const drawable = component<Drawable>("spatial.drawable");

interface Slot extends Instance {
  root: Float32Array;
  entity: Entity;
  part: number;
  index: number;
  source: Optional<Instance>;
  revision: Optional<number>;
}

function matches(a: Binding, b: Binding) {
  return (
    a.pbr === b.pbr &&
    a.surface === b.surface &&
    a.materialGroup === b.materialGroup &&
    a.albedoMap === b.albedoMap &&
    a.lightmap === b.lightmap &&
    a.occluder === b.occluder &&
    a.castShadow === b.castShadow
  );
}

function unchanged(a: Finish, b: Finish) {
  return (
    a.roughness === b.roughness &&
    a.metallic === b.metallic &&
    a.emissive === b.emissive &&
    a.tint?.[0] === b.tint?.[0] &&
    a.tint?.[1] === b.tint?.[1] &&
    a.tint?.[2] === b.tint?.[2]
  );
}

function binding(value: Binding): Binding {
  const result: Binding = { mesh: value.mesh };
  if (value.surface !== undefined) result.surface = value.surface;
  if (value.pbr) result.pbr = value.pbr;
  if (value.materialGroup) result.materialGroup = value.materialGroup;
  if (value.albedoMap) result.albedoMap = value.albedoMap;
  if (value.lightmap) result.lightmap = value.lightmap;
  if (value.occluder !== undefined) result.occluder = value.occluder;
  if (value.castShadow !== undefined) result.castShadow = value.castShadow;
  return result;
}

class Group {
  readonly batch: Binding & { instances: Slot[]; revision: number };
  cursor = 0;
  dirty = false;

  constructor(key: Binding) {
    this.batch = { ...binding(key), instances: [], revision: 0 };
  }

  add(
    entity: Entity,
    root: Float32Array,
    value: Finish,
    part = -1,
    index = 0,
    source?: Instance,
    revision?: number,
  ) {
    const instances = this.batch.instances,
      position = this.cursor++,
      last = instances[position];
    if (
      last &&
      last.entity === entity &&
      last.root === root &&
      last.source === source &&
      last.part === part &&
      last.index === index &&
      (!source || (revision !== undefined && last.revision === revision)) &&
      unchanged(last, value)
    )
      return false;
    const model = source ? multiply(root, source.model) : root;
    const id = source?.motionId;
    const motionId =
      id === undefined
        ? `spatial/${entity}/${part}/#${index}`
        : `spatial/${entity}/${part}/${typeof id}:${id}`;
    const slot: Slot = { motionId, model, root, entity, part, index, source, revision };
    if (value.tint) slot.tint = [...value.tint];
    if (value.emissive !== undefined) slot.emissive = value.emissive;
    if (value.roughness !== undefined) slot.roughness = value.roughness;
    if (value.metallic !== undefined) slot.metallic = value.metallic;
    instances[position] = slot;
    this.dirty = true;
    return true;
  }

  finish() {
    if (this.dirty || this.cursor !== this.batch.instances.length) {
      this.batch.instances.length = this.cursor;
      this.batch.revision++;
    }
    this.dirty = false;
    this.cursor = 0;
  }
}

export class Groups {
  private readonly byMesh = new Map<Mesh, Group[]>();
  private readonly groups: Group[] = [];
  readonly batches: Batch[] = [];
  composed = 0;
  instances = 0;

  private group(key: Binding) {
    let choices = this.byMesh.get(key.mesh);
    if (!choices) {
      choices = [];
      this.byMesh.set(key.mesh, choices);
    }
    for (let i = 0; i < choices.length; i++) if (matches(choices[i].batch, key)) return choices[i];
    const group = new Group(key);
    choices.push(group);
    this.groups.push(group);
    return group;
  }

  add(id: Entity, root: Float32Array, value: Drawable) {
    if (!("batches" in value)) {
      this.group(value).add(id, root, value);
      return;
    }
    for (let part = 0; part < value.batches.length; part++) {
      const batch = value.batches[part],
        group = this.group(batch);
      for (let i = 0; i < batch.instances.length; i++) {
        const item = batch.instances[i];
        if (group.add(id, root, item, part, i, item, batch.revision)) this.composed++;
      }
    }
  }

  finish(): readonly Batch[] {
    let count = 0;
    this.instances = 0;
    for (let i = 0; i < this.groups.length; i++) {
      const group = this.groups[i];
      if (!group.cursor) {
        const mesh = group.batch.mesh;
        const choices = this.byMesh.get(mesh) as Group[];
        choices.splice(choices.indexOf(group), 1);
        if (!choices.length) this.byMesh.delete(mesh);
        continue;
      }
      this.instances += group.cursor;
      group.finish();
      this.groups[count] = group;
      this.batches[count++] = group.batch;
    }
    this.groups.length = count;
    this.batches.length = count;
    return this.batches;
  }

  clear() {
    this.byMesh.clear();
    this.batches.length = 0;
    this.groups.length = 0;
    this.instances = 0;
    this.composed = 0;
  }
}
