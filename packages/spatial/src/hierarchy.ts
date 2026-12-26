import { component, type Entity, type Optional, type Query, type World } from "@crystal/core";
import { multiply, type Quat, transform, type Vec3 } from "@crystal/geometry";

export interface Local {
  parent?: Entity;
  position?: Vec3;
  rotation?: Vec3 | Quat;
  scale?: number | Vec3;
  visible?: boolean;
}

export const local = component<Local>("spatial.local");

function equal(a: Optional<Vec3 | Quat | number>, b: Optional<Vec3 | Quat | number>) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object") return false;
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3] && a.length === b.length;
}

class Placement {
  stamp = 0;
  visible = false;
  matrix: Optional<Float32Array>;
  private base: Optional<Float32Array>;
  private last: Local = {};

  update(value: Local, parent: Optional<Placement>) {
    const base = parent?.matrix;
    if (value.parent !== undefined && !base) {
      this.matrix = undefined;
      this.base = undefined;
      this.visible = false;
      return false;
    }
    this.visible = value.visible !== false && parent?.visible !== false;
    const { position, rotation, scale } = value;
    if (
      this.matrix &&
      this.base === base &&
      equal(this.last.position, position) &&
      equal(this.last.rotation, rotation) &&
      equal(this.last.scale, scale)
    )
      return false;
    const model = transform(position, rotation, scale);
    this.matrix = base ? multiply(base, model) : model;
    this.base = base;
    // Snapshot values, since components may be edited in place between frames.
    this.last = {};
    if (position) this.last.position = [...position];
    if (rotation) this.last.rotation = [...rotation];
    if (scale !== undefined) this.last.scale = typeof scale === "number" ? scale : [...scale];
    return true;
  }
}

export class Hierarchy {
  readonly rows = new Map<Entity, Placement>();
  private readonly path: Entity[] = [];
  readonly nodes: Query<[Local]>;
  private readonly world: World;
  private step = 0;
  transformed = 0;
  constructor(world: World) {
    this.nodes = world.query(local);
    this.world = world;
  }

  sync() {
    this.step++;
    this.transformed = 0;
    this.nodes.each(this.resolve);
    if (this.rows.size !== this.nodes.size)
      for (const [id, row] of this.rows) if (row.stamp !== this.step) this.rows.delete(id);
  }

  private settle(row: Placement, value: Local, base: Optional<Placement>) {
    if (row.update(value, base)) this.transformed++;
    row.stamp = this.step;
  }

  private resolve = (id: Entity, value: Local) => {
    const known = this.rows.get(id);
    if (known?.stamp === this.step) return;
    const parent = value.parent === undefined ? undefined : this.rows.get(value.parent);
    if (known && (value.parent === undefined || parent?.stamp === this.step))
      return this.settle(known, value, parent);
    this.resolveChain(id);
  };

  private resolveChain(id: Entity) {
    let cursor: Optional<Entity> = id;
    let base: Optional<Placement>;
    // A negative stamp marks the current path. Earlier paths are already resolved.
    while (cursor !== undefined) {
      let row = this.rows.get(cursor);
      if (row?.stamp === this.step) {
        base = row;
        break;
      }
      if (row?.stamp === -this.step) throw Error(`Spatial parent cycle at entity ${cursor}`);
      const value: Optional<Local> = this.world.get(cursor, local);
      if (!value) break;
      if (!row) {
        row = new Placement();
        this.rows.set(cursor, row);
      }
      row.stamp = -this.step;
      this.path.push(cursor);
      cursor = value.parent;
    }
    while (this.path.length) {
      const next = this.path.pop() as Entity;
      const row = this.rows.get(next) as Placement;
      this.settle(row, this.world.get(next, local) as Local, base);
      base = row;
    }
  }

  clear() {
    this.path.length = 0;
    this.rows.clear();
    this.transformed = 0;
  }
}
