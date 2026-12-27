import type { Optional } from "@crystal/core";

export type Size = { ram?: number; vram?: number };
export interface Reservation {
  release(after?: Promise<unknown>): void;
}
export interface Lease<T> extends Reservation {
  readonly value: T;
}
export type MemoryOptions = Size & { idleFrames?: number };
export type Asset<T> = Size & { label: string; create: () => T; dispose?: (value: T) => void };
type Bytes = Required<Size>;
type Eviction = "pressure" | "age" | "manual" | "closed";
type Entry = Bytes & {
  id: number;
  label: string;
  refs: number;
  pending: number;
  idleSince: number;
  destroy?: () => void;
};

export class BudgetError extends RangeError {
  override name = "BudgetError";
}

function checked(n: number) {
  if (!Number.isSafeInteger(n) || n < 0) throw RangeError("Expected a non-negative safe integer");
  return n;
}
function bytes({ ram = 0, vram = 0 }: Size): Bytes {
  return { ram: checked(ram), vram: checked(vram) };
}
const tiers = ["ram", "vram"] as const;

export class Memory {
  #limit: Bytes;
  #peak: Bytes = { ram: 0, vram: 0 };
  #used: Bytes = { ram: 0, vram: 0 };
  #freeable: Bytes = { ram: 0, vram: 0 };
  #entries = new Map<number, Entry>();
  #idle = new Map<number, Entry>();
  #next = 0;
  #denied = 0;
  #frame = 0;
  #ttl: number;
  #closed = false;
  #evicted = { pressure: 0, age: 0, manual: 0, closed: 0 };
  #errors = 0;
  #lastError = "";

  constructor({
    ram = 512 * 1024 ** 2,
    vram = 512 * 1024 ** 2,
    idleFrames = 300,
  }: MemoryOptions = {}) {
    this.#limit = bytes({ ram, vram });
    this.#ttl = checked(idleFrames);
  }
  #fit(target: Bytes, reason: Eviction) {
    for (const entry of this.#idle.values()) {
      const ram = this.#used.ram > target.ram;
      const vram = this.#used.vram > target.vram;
      if (!ram && !vram) break;
      if ((ram && entry.ram) || (vram && entry.vram)) this.#drop(entry, reason);
    }
  }
  #allocate(label: string, size: Size) {
    if (this.#closed) throw Error("Memory is closed");
    const cost = bytes(size);
    if (!label.trim() || (!cost.ram && !cost.vram))
      throw RangeError("Expected a label and positive cost");
    const target = { ram: this.#limit.ram - cost.ram, vram: this.#limit.vram - cost.vram };
    for (const tier of tiers) {
      if (this.#used[tier] - this.#freeable[tier] > target[tier]) {
        this.#denied++;
        throw new BudgetError(
          `${label} needs ${cost[tier]} bytes of ${tier}, ${this.#used[tier]}/${this.#limit[tier]} in use`,
        );
      }
    }
    if (this.#used.ram > target.ram || this.#used.vram > target.vram) this.#fit(target, "pressure");
    if (this.#used.ram > target.ram || this.#used.vram > target.vram || this.#closed)
      throw new BudgetError("Budget changed during eviction");
    const entry: Entry = {
      ...cost,
      label: label.slice(0, 120),
      id: ++this.#next,
      refs: 1,
      pending: 0,
      idleSince: 0,
    };
    this.#entries.set(entry.id, entry);
    for (const tier of tiers) {
      this.#used[tier] += cost[tier];
      this.#peak[tier] = Math.max(this.#peak[tier], this.#used[tier]);
    }
    return entry;
  }
  #pin(entry: Entry) {
    if (this.#idle.delete(entry.id)) for (const tier of tiers) this.#freeable[tier] -= entry[tier];
  }
  #drop(entry: Entry, reason?: Eviction) {
    if (!this.#entries.delete(entry.id)) return;
    this.#pin(entry);
    for (const tier of tiers) this.#used[tier] -= entry[tier];
    if (reason) this.#evicted[reason]++;
    try {
      entry.destroy?.();
    } catch (error) {
      this.#errors++;
      this.#lastError = String(error).slice(0, 200);
    }
  }
  #retire(entry: Entry) {
    if (entry.refs || entry.pending) return;
    if (!entry.destroy) return this.#drop(entry);
    if (this.#closed || !this.#ttl) return this.#drop(entry, this.#closed ? "closed" : "age");
    entry.idleSince = this.#frame;
    this.#idle.set(entry.id, entry);
    for (const tier of tiers) this.#freeable[tier] += entry[tier];
  }
  #release(entry: Entry) {
    let active = true;
    return (after?: Promise<unknown>) => {
      if (!active) return;
      active = false;
      entry.refs--;
      if (!after) return this.#retire(entry);
      entry.pending++;
      const retire = () => {
        entry.pending--;
        this.#retire(entry);
      };
      after.then(retire, retire);
    };
  }
  reserve(label: string, size: Size): Reservation {
    return { release: this.#release(this.#allocate(label, size)) };
  }
  asset<T>(spec: Asset<T>) {
    let live: Optional<{ entry: Entry; value: T }>;
    const acquire = (): Lease<T> => {
      if (this.#closed) throw Error("Memory is closed");
      if (live) {
        this.#pin(live.entry);
        live.entry.refs++;
      } else {
        const entry = this.#allocate(spec.label, spec);
        try {
          live = { entry, value: spec.create() };
        } catch (error) {
          this.#drop(entry);
          throw error;
        }
        entry.destroy = () => {
          const item = live;
          live = undefined;
          if (item) spec.dispose?.(item.value);
        };
      }
      let release: Optional<Reservation["release"]> = this.#release(live.entry);
      return {
        get value() {
          if (!release || !live) throw Error("Lease was released");
          return live.value;
        },
        release(after) {
          release?.(after);
          release = undefined;
        },
      };
    };
    const evict = () => {
      if (!live || live.entry.refs || live.entry.pending) return false;
      this.#drop(live.entry, "manual");
      return true;
    };
    return { acquire, evict };
  }
  advance() {
    this.#frame++;
    for (const entry of this.#idle.values()) {
      if (this.#frame - entry.idleSince < this.#ttl) break;
      this.#drop(entry, "age");
    }
  }
  trim(target?: Size) {
    this.#fit(target ? bytes({ ...this.#limit, ...target }) : { ram: 0, vram: 0 }, "manual");
    return this.status();
  }
  close() {
    this.#closed = true;
    this.#fit({ ram: 0, vram: 0 }, "closed");
  }
  list({ after = 0, limit = 32 } = {}) {
    checked(after);
    if (checked(limit) < 1 || limit > 128) throw RangeError("Invalid resource page size");
    const items = [];
    let more = false;
    for (const e of this.#entries.values()) {
      if (e.id <= after) continue;
      if (items.length === limit) {
        more = true;
        break;
      }
      items.push({
        id: e.id,
        label: e.label,
        ram: e.ram,
        vram: e.vram,
        refs: e.refs,
        pending: e.pending,
        idleFrames: this.#idle.has(e.id) ? this.#frame - e.idleSince : 0,
      });
    }
    return { items, more };
  }
  #report(tier: keyof Bytes) {
    let pending = 0;
    for (const entry of this.#entries.values())
      if (!entry.refs && entry.pending) pending += entry[tier];
    const idle = this.#freeable[tier],
      used = this.#used[tier];
    return {
      used,
      peak: this.#peak[tier],
      limit: this.#limit[tier],
      pending,
      idle,
      pinned: used - idle - pending,
    };
  }
  usage() {
    return {
      ram: { used: this.#used.ram, peak: this.#peak.ram },
      vram: { used: this.#used.vram, peak: this.#peak.vram },
    };
  }
  status() {
    return {
      ram: this.#report("ram"),
      vram: this.#report("vram"),
      denied: this.#denied,
      count: this.#entries.size,
      evicted: { ...this.#evicted },
      errors: this.#errors,
      lastError: this.#lastError,
    };
  }
}
export { ResourceScope } from "./scope.ts";
export { type TextureSize, textureBytes } from "./texture.ts";
