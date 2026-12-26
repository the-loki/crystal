import type { Optional } from "@crystal/core";

export interface PageOptions {
  maxLevel: number;
  capacity: number;
}
export interface PageWrite {
  id: number;
  slot: number;
}

function check(n: number, max: number) {
  if (!Number.isInteger(n) || n < 0 || n > max) throw RangeError("Page index outside the quadtree");
}

function start(level: number) {
  return (4 ** level - 1) / 3;
}
export function pageCount(maxLevel: number) {
  check(maxLevel, 10);
  return start(maxLevel + 1);
}

export function pageId(level: number, x: number, y: number) {
  check(level, 10);
  const side = 2 ** level;
  check(x, side - 1);
  check(y, side - 1);
  return start(level) + y * side + x;
}
export function pageAt(id: number) {
  check(id, pageCount(10) - 1);
  const level = Math.floor(Math.log2(3 * id + 1) / 2);
  const side = 2 ** level;
  const offset = id - start(level);
  return { level, x: offset % side, y: Math.floor(offset / side) };
}

export class PagePool {
  #table: Uint32Array<ArrayBuffer>;
  #full = false;
  get table() {
    return this.#table;
  }
  destroy() {
    this.#table = new Uint32Array(0);
    this.#free.length = 0;
    this.#mapped.clear();
    this.#changed.clear();
    this.#full = false;
  }
  #dirty(id: number) {
    if (this.#full) return;
    this.#changed.add(id);
    if (this.#changed.size > 4096) {
      this.#changed.clear();
      this.#full = true;
    }
  }
  readonly capacity: number;
  readonly maxLevel: number;
  #mapped = new Map<number, number>();
  #free: number[] = [];
  #changed = new Set<number>();
  #evictions = 0;
  #updates = 0;
  #hits = 0;
  #requests = 0;

  constructor({ maxLevel, capacity }: PageOptions) {
    const count = pageCount(maxLevel);
    check(capacity - 1, count - 1);
    this.maxLevel = maxLevel;
    this.capacity = capacity;
    this.#table = new Uint32Array(count);
    for (let i = capacity - 1; i > 0; i--) this.#free.push(i);
  }
  #remove(id: number) {
    const value = this.table[id];
    if (!value) return;
    if (id) this.#free.push(value - 1);
    this.#mapped.delete(id);
    this.table[id] = 0;
    this.#dirty(id);
  }
  invalidate(id?: number) {
    if (id === undefined) {
      for (const key of this.#mapped.keys()) this.#remove(key);
      return;
    }
    check(id, this.table.length - 1);
    this.#remove(id);
  }
  /** Rename resident pages without copying their content. Omitted pages release their slots. */
  remap(translate: (id: number) => Optional<number>) {
    if (!this.table.length) throw Error("Page pool was destroyed");
    const next = new Map<number, number>();
    const released: number[] = [];
    for (const [id, slot] of this.#mapped) {
      const key = translate(id);
      if (key === undefined) {
        if (slot) released.push(slot);
        continue;
      }
      check(key, this.table.length - 1);
      if ((key === 0) !== (slot === 0) || next.has(key)) throw RangeError("Ambiguous page remap");
      next.set(key, slot);
    }
    for (const id of this.#mapped.keys()) {
      this.table[id] = 0;
      this.#dirty(id);
    }
    for (const [id, slot] of next) {
      this.table[id] = slot + 1;
      this.#dirty(id);
    }
    for (const slot of released) this.#free.push(slot);
    this.#mapped = next;
  }

  #slot(wanted: ReadonlySet<number>) {
    if (!this.#free.length) {
      for (const id of this.#mapped.keys())
        if (!wanted.has(id)) {
          this.#remove(id);
          this.#evictions++;
          break;
        }
    }
    const slot = this.#free.pop();
    if (!slot) throw Error("Page pool is full");
    return slot;
  }
  update(requests: Iterable<number>, maxWrites = this.capacity): PageWrite[] {
    if (!this.table.length) throw Error("Page pool was destroyed");
    if (!Number.isSafeInteger(maxWrites) || maxWrites < 1)
      throw RangeError("Invalid page write budget");
    const wanted = new Set([0]);
    for (const id of requests) {
      if (wanted.size === this.capacity) break;
      check(id, this.table.length - 1);
      wanted.add(id);
    }
    const writes: PageWrite[] = [];
    this.#hits = 0;
    this.#requests = wanted.size;
    for (const id of wanted) {
      const value = this.table[id];
      if (value) {
        this.#mapped.delete(id);
        this.#mapped.set(id, value - 1);
        this.#hits++;
      } else if (writes.length < maxWrites) {
        const slot = id === 0 ? 0 : this.#slot(wanted);
        this.table[id] = slot + 1;
        this.#mapped.set(id, slot);
        this.#dirty(id);
        writes.push({ id, slot });
      }
    }
    this.#updates += writes.length;
    return writes;
  }
  lookup(id: number): PageWrite {
    check(id, this.table.length - 1);
    while (!this.table[id]) {
      if (!id) throw Error("Root page is unavailable");
      const { level, x, y } = pageAt(id);
      id = pageId(level - 1, x >> 1, y >> 1);
    }
    return { id, slot: this.table[id] - 1 };
  }
  flush(write: (first: number, last: number) => void) {
    if (this.#full) {
      write(0, this.table.length - 1);
      this.#full = false;
      return;
    }
    if (!this.#changed.size) return;
    const sorted = [...this.#changed].sort((a, b) => a - b);
    let first = sorted[0],
      last = first;
    for (const id of sorted) {
      if (id > last + 32) {
        write(first, last);
        first = id;
      }
      last = id;
    }
    write(first, last);
    this.#changed.clear();
  }
  stats() {
    return {
      capacity: this.capacity,
      resident: this.#mapped.size,
      evictions: this.#evictions,
      updates: this.#updates,
      hits: this.#hits,
      requests: this.#requests,
    };
  }
}
