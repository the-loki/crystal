import type { Optional } from "./types.ts";

declare const value: unique symbol;
export interface Component<T> {
  readonly name: string;
  readonly [value]?: T;
}

export function component<T>(name: string): Component<T> {
  if (!name.trim()) throw Error("A component needs a name");
  return Object.freeze({ name });
}

export type Entity = number;

class Store<T> {
  version = 0;
  readonly ids: Entity[] = [];
  readonly rows: T[] = [];
  readonly index = new Map<Entity, number>();

  set(id: Entity, item: T) {
    let i = this.index.get(id);
    if (i === undefined) {
      i = this.ids.length;
      this.index.set(id, i);
      this.ids.push(id);
      this.version++;
    }
    this.rows[i] = item;
  }

  remove(id: Entity) {
    const i = this.index.get(id);
    if (i === undefined) return false;
    const last = this.ids.length - 1;
    if (i !== last) {
      const other = this.ids[last];
      this.ids[i] = other;
      this.rows[i] = this.rows[last];
      this.index.set(other, i);
    }
    this.version++;
    this.ids.pop();
    this.rows.pop();
    return this.index.delete(id);
  }
}

type Components<Row extends unknown[]> = { [K in keyof Row]: Component<Row[K]> };
export interface Query<Row extends unknown[]> {
  readonly size: number;
  each(fn: (id: Entity, ...values: Row) => void): void;
}

export class World {
  #next = 1;
  #iterating = 0;
  #pending: (() => void)[] = [];

  #structuralEdit() {
    if (this.#iterating) throw Error("Use World.defer for structural edits during a query");
  }

  defer(edit: () => void) {
    if (this.#iterating) this.#pending.push(edit);
    else edit();
  }

  #visit(run: () => void) {
    const start = this.#pending.length;
    this.#iterating++;
    try {
      run();
    } catch (error) {
      this.#pending.length = start;
      throw error;
    } finally {
      this.#iterating--;
    }
    if (!this.#iterating && this.#pending.length) {
      for (const edit of this.#pending.splice(0)) edit();
    }
  }

  remove<T>(id: Entity, type: Component<T>) {
    this.#structuralEdit();
    return this.#table(type).remove(id);
  }

  #entities = new Set<Entity>();
  #tables = new Map<Component<unknown>, Store<unknown>>();

  #table<T>(type: Component<T>) {
    let table = this.#tables.get(type);
    if (!table) {
      for (const key of this.#tables.keys())
        if (key.name === type.name) throw Error(`Duplicate component: ${type.name}`);
      table = new Store<T>();
      this.#tables.set(type, table);
    }
    return table as Store<T>;
  }

  inspect({ after = 0, limit = 32 } = {}) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 256)
      throw RangeError("Entity limit must be 1 through 256");
    const entities = [];
    for (const id of this.#entities) {
      if (id <= after) continue;
      const components = [];
      for (const [type, store] of this.#tables) if (store.index.has(id)) components.push(type.name);
      entities.push({ id, components });
      if (entities.length >= limit) break;
    }
    return { total: this.#entities.size, entities };
  }

  create(): Entity {
    this.#structuralEdit();
    const id = this.#next++;
    this.#entities.add(id);
    return id;
  }

  clear() {
    this.#structuralEdit();
    this.#entities.clear();
    // Existing queries keep their stores. Invalidate indices without recycling IDs.
    for (const store of this.#tables.values()) {
      store.ids.length = 0;
      store.rows.length = 0;
      store.index.clear();
      store.version++;
    }
  }

  destroy(id: Entity) {
    this.#structuralEdit();
    if (!this.#entities.delete(id)) return false;
    for (const store of this.#tables.values()) store.remove(id);
    return true;
  }

  set<T>(id: Entity, type: Component<T>, item: NoInfer<T>) {
    if (!this.#entities.has(id)) throw Error(`Unknown entity: ${id}`);
    const store = this.#table(type);
    if (this.#iterating && !store.index.has(id)) this.#structuralEdit();
    store.set(id, item);
    return this;
  }

  has<T>(id: Entity, type: Component<T>) {
    return this.#tables.get(type)?.index.has(id) ?? false;
  }

  get<T>(id: Entity, type: Component<T>): Optional<T> {
    const store = this.#table(type);
    const i = store.index.get(id);
    return i === undefined ? undefined : store.rows[i];
  }

  require<T>(id: Entity, type: Component<T>): T {
    const store = this.#table(type);
    const i = store.index.get(id);
    if (i === undefined) throw Error(`Missing ${type.name} on entity ${id}`);
    return store.rows[i];
  }

  singleton<T>(type: Component<T>): T {
    const { rows } = this.#table(type);
    if (rows.length !== 1)
      throw Error(`Expected exactly one ${type.name} component, found ${rows.length}`);
    return rows[0];
  }

  query<Row extends [unknown, ...unknown[]]>(...types: Components<Row>): Query<Row> {
    const stores = types.map((type) => this.#table(type));
    const join = new Join(stores);
    return {
      get size() {
        return join.refresh();
      },
      each: (fn) => this.#visit(() => join.each(fn as (id: Entity, ...values: unknown[]) => void)),
    };
  }
}

// Only layout changes invalidate row indices. Values stay live across replacements.
class Join {
  #stores: Store<unknown>[];
  #versions: number[] = [];
  #indices = new Uint32Array();
  #count = 0;

  constructor(stores: Store<unknown>[]) {
    this.#stores = stores;
  }

  refresh() {
    const stores = this.#stores;
    if (stores.length === 1) return stores[0].ids.length;
    if (stores.every((s, i) => s.version === this.#versions[i])) return this.#count;
    const base = stores.reduce((a, b) => (a.ids.length <= b.ids.length ? a : b));
    const size = base.ids.length * stores.length;
    if (this.#indices.length < size || this.#indices.length > size * 4)
      this.#indices = new Uint32Array(size);
    let count = 0;
    ids: for (let i = 0; i < base.ids.length; i++) {
      const id = base.ids[i];
      for (let column = 0; column < stores.length; column++) {
        const table = stores[column];
        const row = table.ids[i] === id ? i : table.index.get(id);
        if (row === undefined) continue ids;
        this.#indices[count * stores.length + column] = row;
      }
      count++;
    }
    this.#versions = stores.map((s) => s.version);
    this.#count = count;
    return count;
  }

  each(fn: (id: Entity, ...values: unknown[]) => void) {
    const n = this.refresh(),
      stores = this.#stores,
      first = stores[0],
      indices = this.#indices;
    if (stores.length === 1) {
      for (let i = 0; i < n; i++) fn(first.ids[i], first.rows[i]);
      return;
    }
    if (stores.length === 2) {
      const second = stores[1];
      for (let i = 0; i < n * 2; i += 2) {
        const row = indices[i];
        fn(first.ids[row], first.rows[row], second.rows[indices[i + 1]]);
      }
      return;
    }
    const values = [];
    for (let i = 0; i < n * stores.length; i += stores.length) {
      for (let j = 0; j < stores.length; j++) values[j] = stores[j].rows[indices[i + j]];
      fn(first.ids[indices[i]], ...values);
    }
  }
}
