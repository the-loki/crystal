import type { Optional } from "@crystal/core";
import { PageTable, pageAt, pageId, type TableOptions } from "@crystal/pages";
import type { Reservation } from "@crystal/resources";
import { TileRequests } from "./requests.ts";
import { binding } from "./sampling.ts";
import { type TileSource, tileBytes } from "./tiles.ts";

export { proceduralTiles, type Texel, type Tile, type TileSource } from "./tiles.ts";

export interface TextureOptions extends TableOptions {
  source: TileSource;
  format?: "rgba8unorm" | "rgba8unorm-srgb";
  maxUploads?: number;
  maxLoads?: number;
}

export class VirtualTexture {
  readonly binding: ReturnType<typeof binding>;
  #device: GPUDevice;
  #pages: PageTable;
  #cache: GPUTexture;
  #requests: TileRequests;
  #ticket: Optional<Reservation>;
  #budget: number;
  #destroyed = false;
  #next = 0;
  #applied = 0;
  #wanted: number[] = [];
  #bytes: number;

  constructor(device: GPUDevice, options: TextureOptions) {
    const {
      source,
      capacity,
      memory,
      format = "rgba8unorm",
      maxUploads = 4,
      maxLoads = 4,
    } = options;
    this.#device = device;
    this.#budget = maxUploads;
    if (!Number.isSafeInteger(maxUploads) || maxUploads < 1)
      throw RangeError("Invalid tile upload limit");
    const side = source.tileSize + 2;
    const bytes = tileBytes(source.tileSize);
    this.#bytes = bytes * capacity;
    if (
      capacity > device.limits.maxTextureArrayLayers ||
      side > device.limits.maxTextureDimension2D
    )
      throw RangeError("Texture exceeds device limits");
    this.#requests = new TileRequests(source, maxLoads, memory);
    this.#pages = new PageTable(device, options);
    try {
      this.#ticket = memory?.reserve("Virtual texture tile pool", { vram: this.#bytes });
      const root = memory?.reserve("Virtual texture root transfer", { ram: bytes });
      try {
        const data = source.root();
        if (data.byteLength !== bytes) throw RangeError("Root tile has the wrong byte length");
        this.#cache = device.createTexture({
          label: "Virtual texture",
          format,
          size: [side, side, capacity],
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });
        this.#write(0, data);
      } finally {
        root?.release();
      }
      this.#pages.update([]);
      this.binding = binding(device, this.#cache, this.#pages);
    } catch (error) {
      this.destroy();
      throw error;
    }
  }
  #write(slot: number, data: Uint8Array) {
    const side = this.#cache.width;
    this.#device.queue.writeTexture(
      { texture: this.#cache, origin: [0, 0, slot] },
      data,
      { bytesPerRow: side * 4 },
      [side, side],
    );
  }
  #active() {
    if (this.#destroyed) throw Error("Virtual texture was destroyed");
  }
  probe(u: number, v: number, level: number) {
    this.#active();
    const { pool } = this.#pages;
    if (
      !(
        u >= 0 &&
        u <= 1 &&
        v >= 0 &&
        v <= 1 &&
        Number.isInteger(level) &&
        level >= 0 &&
        level <= pool.maxLevel
      )
    )
      throw RangeError("Probe is outside the virtual texture");
    const side = 2 ** level;
    const cell = (x: number) => Math.min(side - 1, Math.floor(x * side));
    const requested = pageId(level, cell(u), cell(v));
    const page = pool.lookup(requested);
    return { requested, ...page, ...pageAt(page.id) };
  }
  request(ids: Iterable<number>) {
    this.#active();
    const next = new Set<number>();
    for (const id of ids) {
      if (next.size >= this.#pages.pool.capacity - 1) break;
      if (!Number.isInteger(id) || id < 0 || id >= this.#pages.pool.table.length)
        throw RangeError("Invalid requested page");
      if (id) next.add(id);
    }
    this.#wanted = [...next];
    this.#load();
  }
  #load() {
    this.#requests.request(this.#wanted.filter((id) => !this.#pages.pool.table[id]));
  }
  update() {
    this.#active();
    const ready = this.#wanted.filter((id) => this.#pages.pool.table[id] || this.#requests.has(id));
    const writes = this.#pages.update(ready, this.#budget);
    for (const { id, slot } of writes) {
      this.#write(slot, this.#requests.get(id));
      this.#requests.consume(id);
    }
    this.#load();
    return writes.length;
  }
  async settle() {
    this.#active();
    for (;;) {
      this.update();
      const { loading, ready } = this.#requests.stats();
      if (!loading && !ready) return;
      await this.#requests.wait();
      if (this.#destroyed) return;
    }
  }
  capture(encoder: GPUCommandEncoder) {
    this.#active();
    const available = this.#pages.canCapture;
    const seq = ++this.#next;
    const read = this.#pages.capture(encoder);
    return async () => {
      const ids = await read();
      if (!available || seq <= this.#applied || this.#destroyed) return;
      this.#applied = seq;
      this.request(ids.reverse());
    };
  }
  retry() {
    this.#active();
    this.#requests.retry();
    this.#load();
  }
  invalidate() {
    this.#active();
    this.#applied = this.#next;
    this.request([]);
    const table = this.#pages.pool.table;
    for (let i = 1; i < table.length; i++) if (table[i]) this.#pages.invalidate(i);
    this.#pages.update([]);
  }
  stats() {
    return {
      ...this.#pages.stats(),
      maxLevel: this.#pages.pool.maxLevel,
      ...this.#requests.stats(),
      poolBytes: this.#bytes,
      wanted: this.#wanted.length,
      missing: this.#wanted.filter((id) => !this.#pages.pool.table[id]).length,
    };
  }
  destroy() {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#wanted = [];
    this.#requests.request([]);
    this.#cache?.destroy();
    this.#pages.destroy();
    this.#ticket?.release(this.#device.queue.onSubmittedWorkDone());
  }
}
