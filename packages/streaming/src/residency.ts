import type { Optional } from "@crystal/core";
import { BudgetError, type Memory, type Reservation } from "@crystal/resources";
import { decode, directory, type MeshReader } from "./archive.ts";
import { ClusterHeap } from "./cluster-heap.ts";
import { ClusterPlan } from "./cluster-plan.ts";
import { littleEndian, type MeshManifest, type MeshPage } from "./format.ts";

export interface ClusterCacheOptions {
  bytes: number;
  upload: (offsetBytes: number, data: Uint8Array<ArrayBuffer>) => void;
  memory?: Memory;
  maxLoads?: number;
  signal?: AbortSignal;
}

function disposed(): never {
  throw Error("Cluster cache was destroyed");
}

function metadata(count: number) {
  // Numeric snapshot: twelve scalars per page, one child link per non-root page.
  return (count * 12 + count - 1) * 8 + count * (4 * 4 + 1);
}

type Group = { left: number; right: number; bytes: number; seen: number };
type Job = {
  controller: AbortController;
  reading: Promise<void>;
  done: Promise<void>;
  slots: number;
  ticket: Optional<Reservation>;
  group: Group;
};

export class ClusterCache {
  /** Live byte addresses. Treat this view as read-only, -1 means unavailable. */
  readonly locations: Int32Array<ArrayBuffer>;
  private readonly pages: MeshPage[];
  private read: MeshReader;
  private upload: ClusterCacheOptions["upload"];
  private readonly memory: Optional<Memory>;
  private readonly ticket: Optional<Reservation>;
  private readonly tangents: boolean;
  private readonly alpha: boolean;
  private readonly heap: ClusterHeap;
  private readonly maxBytes: number;
  private readonly maxLoads: number;
  private plan: ClusterPlan;
  private readonly groups = new Map<number, Group>();
  private readonly pending = new Map<number, Job>();
  private readonly active = new Set<Job>();
  private readonly failed = new Map<number, string>();
  private closed = false;
  private loading = 0;
  private clock = 0;
  private cursor = 0;
  private dirty = false;
  private uploaded = 0;
  private released = 0;
  private revision = 0;
  private residentBytes = 0;
  private ramBytes: number;

  private constructor(
    manifest: MeshManifest,
    read: MeshReader,
    options: ClusterCacheOptions,
    ticket: Optional<Reservation>,
  ) {
    const { table, tangents, vertexAlpha } = directory(manifest);
    if (table[0].bytes > options.bytes) throw RangeError("Cluster heap must hold the root page");
    this.pages = table;
    this.plan = new ClusterPlan(table);
    this.maxBytes = options.bytes;
    this.maxLoads = options.maxLoads ?? 4;
    this.heap = new ClusterHeap(options.bytes);
    this.heap.take(table[0].bytes);
    this.tangents = tangents;
    this.alpha = vertexAlpha;
    this.read = read;
    this.upload = options.upload;
    this.memory = options.memory;
    this.ticket = ticket;
    this.ramBytes = metadata(table.length);
    this.locations = new Int32Array(table.length).fill(-1);
  }

  static async open(manifest: MeshManifest, read: MeshReader, options: ClusterCacheOptions) {
    littleEndian();
    const { bytes, maxLoads = 4, signal = new AbortController().signal } = options;
    signal.throwIfAborted();
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > 2 ** 31 || bytes % 4)
      throw RangeError("Invalid cluster heap capacity");
    if (!Number.isSafeInteger(maxLoads) || maxLoads < 1)
      throw RangeError("Invalid cluster read limit");
    if (!Array.isArray(manifest.pages) || !manifest.pages.length)
      throw RangeError("Invalid mesh manifest");
    const ticket = options.memory?.reserve("Cluster directory", {
      ram: metadata(manifest.pages.length),
    });
    try {
      const cache = new ClusterCache(manifest, read, options, ticket);
      await cache.root(signal);
      return cache;
    } catch (error) {
      ticket?.release();
      throw error;
    }
  }

  private async fetch(page: MeshPage, signal: AbortSignal) {
    signal.throwIfAborted();
    const { id, bytes, offset } = page;
    const data = await this.read({ id, bytes, offset }, signal);
    signal.throwIfAborted();
    if (!(data instanceof Uint8Array) || data.byteOffset % 4 || data.byteLength !== bytes)
      throw RangeError("Invalid cluster payload size or alignment");
    // Validate shared data only after copying so concurrent writes cannot change an index.
    const copy = !(data.buffer instanceof ArrayBuffer);
    const scratch = copy
      ? this.memory?.reserve("Cluster shared snapshot", { ram: bytes })
      : undefined;
    try {
      const view =
        data.buffer instanceof ArrayBuffer
          ? new Uint8Array(data.buffer, data.byteOffset, bytes)
          : new Uint8Array(data);
      decode(view, page, this.tangents, this.alpha);
      return view;
    } finally {
      scratch?.release();
    }
  }

  private async root(signal: AbortSignal) {
    const page = this.pages[0];
    const staging = this.memory?.reserve("Cluster root read", { ram: page.bytes });
    try {
      const data = await this.fetch(page, signal);
      signal.throwIfAborted();
      this.upload(0, data);
      this.locations[0] = 0;
      this.residentBytes = page.bytes;
      this.uploaded++;
      this.revision++;
    } finally {
      staging?.release();
    }
  }

  get directory(): readonly MeshPage[] {
    return this.pages;
  }

  get version() {
    return this.revision;
  }

  /** Snapshot per-parent GPU refinement priorities without waiting for reads. */
  feed(priorities: Uint32Array) {
    if (this.closed) disposed();
    if (!(priorities instanceof Uint32Array) || priorities.length !== this.pages.length)
      throw RangeError("Expected a priority per page");
    if (!this.dirty && this.plan.same(priorities)) return;
    this.dirty = false;
    this.cursor = 0;
    this.clock++;
    const held = (id: number) => this.groups.has(id) || this.pending.has(id);
    this.plan.update(priorities, this.maxBytes - this.pages[0].bytes, held, this.failed);
    for (const [id, group] of this.groups) if (this.plan.priorities[id]) group.seen = this.clock;
    for (const [id, job] of this.pending) if (!this.plan.wanted[id]) this.cancel(id, job);
    this.pump();
  }

  private cancel(id: number, job: Job) {
    this.pending.delete(id);
    this.free(id, job.group);
    job.ticket?.release(job.reading);
    job.controller.abort();
  }

  private free(id: number, group: Group) {
    const first = this.pages[this.pages[id].children[0]].bytes;
    this.heap.release(group.left, first);
    this.heap.release(group.right, group.bytes - first);
  }

  private evict(id: number, group: Group) {
    this.groups.delete(id);
    for (const page of this.pages[id].children) this.locations[page] = -1;
    this.free(id, group);
    this.residentBytes -= group.bytes;
    this.released += 2;
    this.revision++;
  }

  private victim() {
    const { wanted, priorities } = this.plan;
    let candidate = -1;
    let seen = Infinity;
    for (const [id, group] of this.groups) {
      if (wanted[id]) continue;
      const [left, right] = this.pages[id].children;
      if (this.groups.has(left) || this.groups.has(right)) continue;
      if (
        candidate < 0 ||
        priorities[id] < priorities[candidate] ||
        (priorities[id] === priorities[candidate] && group.seen < seen)
      ) {
        candidate = id;
        seen = group.seen;
      }
    }
    return candidate;
  }

  private allocate(bytes: number) {
    let offset = this.heap.take(bytes);
    while (offset < 0) {
      const id = this.victim();
      const group = this.groups.get(id);
      if (!group) return -1;
      this.evict(id, group);
      offset = this.heap.take(bytes);
    }
    return offset;
  }

  private pair(id: number, bytes: number): Optional<Group> {
    const first = this.pages[this.pages[id].children[0]].bytes;
    const second = bytes - first;
    // Fit the larger page first. Sibling addresses can straddle a still-visible allocation.
    const large = this.allocate(Math.max(first, second));
    if (large < 0) return;
    const small = this.allocate(Math.min(first, second));
    if (small < 0) {
      this.heap.release(large, Math.max(first, second));
      return;
    }
    const left = first >= second ? large : small;
    const right = first >= second ? small : large;
    return { left, right, bytes, seen: this.clock };
  }

  /** Drop unrequested pairs now. Otherwise they remain reusable until heap pressure. */
  trim() {
    const { priorities } = this.plan;
    // Manifest validation guarantees that a parent has the smaller page id.
    for (const [id, group] of [...this.groups].sort(([a], [b]) => b - a))
      if (!priorities[id]) this.evict(id, group);
  }

  private pump() {
    if (this.closed) return;
    for (let i = this.cursor; i < this.plan.ids.length; i++) {
      const id = this.plan.ids[i];
      if (this.loading >= this.maxLoads) break;
      if (this.locations[id] < 0) continue;
      if (i === this.cursor) this.cursor++;
      if (this.pending.has(id) || this.groups.has(id) || this.failed.has(id)) continue;
      const bytes = this.plan.size(id);
      let ticket: Optional<Reservation>;
      try {
        ticket = this.memory?.reserve(`Cluster pair ${id}`, { ram: bytes });
      } catch (error) {
        if (error instanceof BudgetError) {
          if (this.active.size) {
            this.cursor = Math.min(this.cursor, i);
            return;
          }
          this.dirty = true;
          this.plan.limited++;
          continue;
        }
        this.dirty = true;
        this.failed.set(id, String(error).slice(0, 256));
        continue;
      }
      const group = this.pair(id, bytes);
      if (!group) {
        ticket?.release();
        this.plan.limited++;
        continue;
      }
      this.start(id, group, ticket);
    }
  }

  private start(id: number, group: Group, ticket: Optional<Reservation>) {
    const slots = Math.min(2, this.maxLoads - this.loading);
    const job = {
      controller: new AbortController(),
      reading: Promise.resolve(),
      done: Promise.resolve(),
      slots,
      ticket,
      group,
    };
    this.pending.set(id, job);
    this.active.add(job);
    this.loading += slots;
    this.ramBytes += group.bytes;
    job.reading = Promise.resolve().then(() => this.receive(id, job));
    // Settle both regular and canceled RAM reservations before dispatching the next pair.
    job.done = job.reading
      .finally(() => ticket?.release())
      .finally(() => {
        if (this.pending.get(id) === job) {
          this.pending.delete(id);
          if (!this.groups.has(id)) this.free(id, group);
        }
        this.active.delete(job);
        this.ramBytes -= group.bytes;
        this.loading -= slots;
        this.pump();
      });
  }

  private async receive(id: number, { controller, slots, group }: Job) {
    const { signal } = controller;
    if (signal.aborted) return;
    const [left, right] = this.pages[id].children;
    const reads = [this.fetch(this.pages[left], signal)];
    try {
      if (slots === 1) await reads[0];
      reads.push(this.fetch(this.pages[right], signal));
      const [a, b] = await Promise.all(reads);
      signal.throwIfAborted();
      this.upload(group.left, a);
      signal.throwIfAborted();
      this.upload(group.right, b);
      signal.throwIfAborted();
      this.locations[left] = group.left;
      this.locations[right] = group.right;
      this.pending.delete(id);
      group.seen = this.clock;
      this.groups.set(id, group);
      this.residentBytes += group.bytes;
      this.uploaded += 2;
      this.revision++;
    } catch (error) {
      if (!signal.aborted) {
        this.dirty = true;
        this.failed.set(id, String(error).slice(0, 256));
        controller.abort();
      }
      await Promise.allSettled(reads);
    }
  }

  /** Retry failed pairs against the latest demand, preserving all valid ancestors. */
  retry() {
    this.failed.clear();
    this.dirty = true;
    this.feed(this.plan.priorities);
  }

  async idle() {
    while (this.active.size) await Promise.all([...this.active].map((job) => job.done));
  }

  stats() {
    let idleBytes = 0;
    for (const [id, group] of this.groups) if (!this.plan.priorities[id]) idleBytes += group.bytes;
    return {
      version: this.version,
      maxBytes: this.maxBytes,
      maxLoads: this.maxLoads,
      idleBytes,
      resident: this.closed ? 0 : 1 + 2 * this.groups.size,
      residentBytes: this.residentBytes,
      reservedBytes: this.heap.used,
      pending: this.pending.size,
      loading: this.loading,
      canceling: this.active.size - this.pending.size,
      budgetLimited: this.plan.limited,
      failed: Object.fromEntries(this.failed),
      uploaded: this.uploaded,
      released: this.released,
      ramBytes: this.ramBytes,
    };
  }

  destroy() {
    if (this.closed) return;
    this.closed = true;
    for (const [id, job] of this.pending) this.cancel(id, job);
    for (const [id, group] of this.groups) this.free(id, group);
    this.heap.release(0, this.pages[0].bytes);
    this.released += this.groups.size * 2 + 1;
    this.groups.clear();
    this.failed.clear();
    this.locations.fill(-1);
    this.ticket?.release();
    this.ramBytes -= metadata(this.pages.length);
    this.pages.length = 0;
    this.plan = new ClusterPlan(this.pages);
    this.read = disposed;
    this.upload = disposed;
    this.residentBytes = 0;
    this.revision++;
  }
}
