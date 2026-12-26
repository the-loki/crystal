import type { Optional } from "@crystal/core";
import type { Batch, MeshData, SurfaceKind } from "@crystal/renderer";
import { BudgetError, type Memory, type Reservation } from "@crystal/resources";
import { type Resident, select, validate } from "./select.ts";
import type { Cluster, GeometrySource, MeshFactory, StreamOptions, View } from "./types.ts";

type Request = {
  controller: AbortController;
  done: Promise<void>;
  reservation: Optional<Reservation>;
};
type Ready = { data: MeshData; reservation: Optional<Reservation> };

export class GeometryStream {
  private readonly renderer: MeshFactory;
  private readonly load: GeometrySource["load"];
  private readonly memory: Optional<Memory>;
  private readonly maxBytes: number;
  private readonly maxLoads: number;
  private readonly surface: SurfaceKind;
  private readonly resident = new Map<string, Resident>();
  private readonly pending = new Map<string, Request>();
  private readonly canceling = new Set<Promise<void>>();
  private blocked = false;
  private readonly ready = new Map<string, Ready>();
  private readonly failed = new Map<string, string>();
  private readonly root: Resident;
  private selected: Resident[] = [];
  private released = 0;
  private reserved = 0;
  private limited = 0;
  private version = 0;

  constructor(renderer: MeshFactory, source: GeometrySource, options: StreamOptions = {}) {
    this.renderer = renderer;
    this.load = source.load.bind(source);
    this.maxBytes = options.maxBytes ?? 8 * 1024 * 1024;
    this.maxLoads = options.maxLoads ?? 4;
    this.surface = options.surface ?? "solid";
    if (!Number.isSafeInteger(this.maxBytes) || this.maxBytes < source.root.bytes)
      throw RangeError("The geometry budget must cover the root page");
    if (!Number.isSafeInteger(this.maxLoads) || this.maxLoads < 1)
      throw RangeError("Invalid page load limit");
    validate(source.root);
    this.memory = options.memory;
    const reservation = this.reserve(source.root);
    try {
      this.root = this.install(source.root, source.initial);
    } finally {
      reservation?.release();
    }
    this.selected = [this.root];
    this.reserved = source.root.bytes;
  }

  private reserve(page: Cluster) {
    return this.memory?.reserve(`Geometry page ${page.id}`, { ram: page.bytes });
  }

  private install(page: Cluster, data: MeshData): Resident {
    if (data.vertices.byteLength + data.indices.byteLength !== page.bytes)
      throw Error(`Page size mismatch for ${page.id}`);
    const children = page.children();
    for (const child of children) {
      validate(child);
      if (child.depth !== page.depth + 1) throw Error(`Invalid child depth for ${child.id}`);
    }
    const model = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const mesh = this.renderer.createMesh(data);
    const batch = { mesh, instances: [{ model }], revision: 0, surface: this.surface };
    const entry = { page, batch, children };
    this.resident.set(page.id, entry);
    return entry;
  }

  private discard(needed: ReadonlyMap<string, Cluster>) {
    for (const [id, item] of this.resident) {
      if (needed.has(id)) continue;
      item.batch.mesh.destroy();
      this.resident.delete(id);
      this.released++;
    }
    for (const [id, request] of this.pending) {
      if (needed.has(id)) continue;
      this.canceling.add(request.done);
      request.controller.abort();
      request.reservation?.release(request.done);
      this.pending.delete(id);
    }
    for (const [id, item] of this.ready) {
      if (needed.has(id)) continue;
      this.ready.delete(id);
      item.reservation?.release();
    }
    for (const id of this.failed.keys()) if (!needed.has(id)) this.failed.delete(id);
  }

  private async receive(page: Cluster, signal: AbortSignal, reservation: Optional<Reservation>) {
    try {
      const data = await this.load(page, signal);
      if (!signal.aborted) this.ready.set(page.id, { data, reservation });
    } catch (error) {
      reservation?.release();
      if (!signal.aborted) this.failed.set(page.id, String(error));
    }
  }

  private request(needed: ReadonlyMap<string, Cluster>) {
    this.blocked = false;
    if (this.ready.size) return 1;
    for (const [id, page] of needed) {
      if (this.resident.has(id) || this.pending.has(id) || this.failed.has(id)) continue;
      if (this.pending.size + this.canceling.size >= this.maxLoads) {
        this.blocked = true;
        break;
      }
      let reservation: Optional<Reservation>;
      try {
        reservation = this.reserve(page);
      } catch (error) {
        if (!(error instanceof BudgetError)) throw error;
        return 1;
      }
      const controller = new AbortController();
      const done = this.receive(page, controller.signal, reservation).finally(() => {
        if (controller.signal.aborted) this.canceling.delete(done);
        else this.pending.delete(id);
      });
      this.pending.set(id, { controller, done, reservation });
    }
    return 0;
  }

  update(view: View): readonly Batch[] {
    if (!this.resident.size) throw Error("Geometry stream was destroyed");
    this.version++;
    let plan = select(this.root, this.resident, view, this.maxBytes);
    this.discard(plan.needed);
    if (this.ready.size) {
      for (const [id, { data, reservation }] of this.ready) {
        const page = plan.needed.get(id);
        if (!page) continue;
        try {
          this.install(page, data);
        } catch (error) {
          // Old meshes still count until the GPU retires them. Keep the charged payload for retry.
          if (error instanceof BudgetError && this.memory?.status().vram.pending) break;
          this.failed.set(id, String(error));
        }
        reservation?.release();
        this.ready.delete(id);
      }
      plan = select(this.root, this.resident, view, this.maxBytes);
      this.discard(plan.needed);
    }
    const throttled = this.request(plan.needed);
    if (
      this.selected.length !== plan.draw.size ||
      !this.selected.every((item) => plan.draw.has(item))
    ) {
      this.selected = [...plan.draw].sort((a, b) => (a.page.id < b.page.id ? -1 : 1));
    }
    this.reserved = plan.reserved;
    this.limited = plan.budgetLimited + throttled;
    return this.selected.map((item) => item.batch);
  }

  async settle(view: View) {
    let batches = this.update(view);
    while (this.pending.size || this.blocked) {
      const version = this.version;
      if (this.pending.size)
        await Promise.all([...this.pending.values()].map((request) => request.done));
      else await Promise.race(this.canceling);
      if (this.version !== version) return this.selected.map((item) => item.batch);
      batches = this.update(view);
    }
    return batches;
  }

  retry() {
    this.failed.clear();
  }
  stats() {
    let residentBytes = 0;
    for (const item of this.resident.values()) residentBytes += item.page.bytes;
    return {
      resident: this.resident.size,
      residentBytes,
      reservedBytes: this.reserved,
      pending: this.pending.size,
      canceling: this.canceling.size,
      ready: this.ready.size,
      failed: Object.fromEntries(this.failed),
      selected: this.selected.map((item) => item.page.id),
      released: this.released,
      budgetLimited: this.limited,
    };
  }
  destroy() {
    this.version++;
    this.discard(new Map());
    this.limited = 0;
    this.selected = [];
    this.reserved = 0;
  }
}
