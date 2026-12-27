import type { Entity, Optional, Query, World } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import { type Drawable, drawable, Groups } from "./batches.ts";
import { Hierarchy, type Local, local } from "./hierarchy.ts";

export { type Drawable, drawable, type Local, local };

export function spawn(world: World, value: Local = {}, model?: Drawable) {
  const id = world.create();
  world.set(id, local, value);
  if (model) world.set(id, drawable, model);
  return id;
}

export class Spatial {
  private poses: Optional<Hierarchy>;
  private readonly groups = new Groups();
  private models: Optional<Query<[Local, Drawable]>>;
  private memory: Optional<Memory>;
  private reserved = 0;
  private lease: Optional<Reservation>;

  constructor(world: World, { memory }: { memory?: Memory } = {}) {
    this.poses = new Hierarchy(world);
    this.models = world.query(local, drawable);
    this.memory = memory;
  }

  matrix(id: Entity) {
    return this.poses?.rows.get(id)?.matrix;
  }

  visible(id: Entity) {
    return this.poses?.rows.get(id)?.visible ?? false;
  }

  stats() {
    const { composed, instances, batches } = this.groups;
    return {
      entities: this.poses?.rows.size ?? 0,
      transformed: this.poses?.transformed ?? 0,
      composed,
      instances,
      batches: batches.length,
    };
  }

  private attach = (id: Entity, _: Local, value: Drawable) => {
    const pose = this.poses?.rows.get(id);
    if (pose?.visible && pose.matrix) this.groups.add(id, pose.matrix, value);
  };

  private budget(count: number) {
    if (!this.memory || count === this.reserved) return;
    this.lease?.release();
    this.lease = count ? this.memory.reserve("Spatial matrices", { ram: count * 64 }) : undefined;
    this.reserved = count;
  }

  private reserveParts(models: Query<[Local, Drawable]>, count: number) {
    models.each((id, _, value) => {
      if ("batches" in value && this.visible(id)) {
        for (const batch of value.batches) count += batch.instances.length;
      }
    });
    this.budget(count);
  }

  sync() {
    const { poses, models } = this;
    if (!poses || !models) throw Error("Spatial is disposed");
    try {
      const roots = poses.nodes.size;
      if (roots > this.reserved) this.budget(roots);
      poses.sync();
      if (this.memory) this.reserveParts(models, roots);
      this.groups.composed = 0;
      models.each(this.attach);
      return this.groups.finish();
    } catch (error) {
      this.clear();
      throw error;
    }
  }

  private clear() {
    this.poses?.clear();
    this.groups.clear();
    this.budget(0);
  }

  dispose() {
    this.clear();
    this.poses = undefined;
    this.models = undefined;
    this.memory = undefined;
  }
}
