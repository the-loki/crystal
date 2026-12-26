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
  readonly ids: Entity[] = [];
  readonly rows: T[] = [];
  readonly index = new Map<Entity, number>();

  set(id: Entity, item: T) {
    let i = this.index.get(id);
    if (i === undefined) {
      i = this.ids.length;
      this.index.set(id, i);
      this.ids.push(id);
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
    this.ids.pop();
    this.rows.pop();
    return this.index.delete(id);
  }
}

type Components<Row extends unknown[]> = { [K in keyof Row]: Component<Row[K]> };
export interface Query<Row extends unknown[]> {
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

  get<T>(id: Entity, type: Component<T>): Optional<T> {
    const store = this.#table(type);
    const i = store.index.get(id);
    return i === undefined ? undefined : store.rows[i];
  }

  query<Row extends [unknown, ...unknown[]]>(...types: Components<Row>): Query<Row> {
    const stores = types.map((type) => this.#table(type));
    return {
      each: (fn) =>
        this.#visit(() => {
          const primary = stores.reduce((a, b) => (a.ids.length <= b.ids.length ? a : b));
          const values = [] as unknown as Row;
          ids: for (const id of primary.ids) {
            for (let i = 0; i < stores.length; i++) {
              const store = stores[i];
              const index = store.index.get(id);
              if (index === undefined) continue ids;
              values[i] = store.rows[index];
            }
            fn(id, ...values);
          }
        }),
    };
  }
}
