import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import type { Memory, Reservation } from "@crystal/resources";
import { type PageOptions, PagePool, pageCount } from "./pool.ts";

export interface TableOptions extends PageOptions {
  memory?: Memory;
  label?: string;
}

function decode(bits: Uint32Array, limit: number) {
  const ids: number[] = [];
  for (let i = 0; i < bits.length; i++) {
    let word = bits[i];
    while (word) {
      const id = i * 32 + 31 - Math.clz32(word & -word);
      if (id < limit) ids.push(id);
      word &= word - 1;
    }
  }
  return ids;
}

export class PageTable {
  readonly pool: PagePool;
  readonly table: GPUBuffer;
  readonly feedback: GPUBuffer;
  #buffers: GPUBuffer[] = [];
  #available: GPUBuffer[] = [];
  #device: GPUDevice;
  #ticket: Optional<Reservation>;
  #destroyed = false;
  #missed = 0;

  constructor(device: GPUDevice, options: TableOptions) {
    const entries = pageCount(options.maxLevel);
    const { memory, label = "Page table" } = options;
    const bits = Math.ceil(entries / 32) * 4;
    const size = entries * 4;
    if (Math.max(bits, size) > device.limits.maxStorageBufferBindingSize)
      throw RangeError("Page table exceeds device limits");
    this.#device = device;
    this.#ticket = memory?.reserve(label, { ram: size, vram: size + 3 * bits });
    const { COPY_SRC, COPY_DST, MAP_READ, STORAGE } = GPUBufferUsage;
    const make = (name: string, size: number, usage: number) => {
      const data = device.createBuffer({ size, usage, label: `${label} ${name}` });
      this.#buffers.push(data);
      return data;
    };
    try {
      this.pool = new PagePool(options);
      this.table = make("mappings", size, STORAGE | COPY_DST);
      this.feedback = make("feedback", bits, STORAGE | COPY_SRC | COPY_DST);
      for (let n = 0; n < 2; n++) this.#available.push(make("readback", bits, MAP_READ | COPY_DST));
    } catch (error) {
      this.destroy();
      throw error;
    }
  }
  #active() {
    if (this.#destroyed) throw Error("Page table was destroyed");
  }
  update(requests: Iterable<number>, maxWrites?: number) {
    this.#active();
    const writes = this.pool.update(requests, maxWrites);
    this.pool.flush((first, last) => {
      this.#device.queue.writeBuffer(
        this.table,
        first * 4,
        this.pool.table,
        first,
        last - first + 1,
      );
    });
    return writes;
  }
  invalidate(id?: number) {
    this.#active();
    this.pool.invalidate(id);
  }
  get canCapture() {
    return !this.#destroyed && this.#available.length > 0;
  }
  capture(encoder: GPUCommandEncoder): () => Promise<number[]> {
    this.#active();
    const target = this.#available.pop();
    if (!target) {
      this.#missed++;
      return async () => [];
    }
    let read = false;
    let aborted = false;
    onFrameAbort(encoder, () => {
      aborted = true;
      if (!read && !this.#destroyed) this.#available.push(target);
    });
    encoder.copyBufferToBuffer(this.feedback, 0, target, 0, this.feedback.size);
    encoder.clearBuffer(this.feedback);
    return async () => {
      if (read) throw Error("Feedback already consumed");
      read = true;
      if (aborted || this.#destroyed) return [];
      try {
        await target.mapAsync(GPUMapMode.READ);
        return decode(new Uint32Array(target.getMappedRange()), this.pool.table.length);
      } catch (error) {
        if (this.#destroyed) return [];
        throw error;
      } finally {
        if (!this.#destroyed) {
          target.unmap();
          this.#available.push(target);
        }
      }
    };
  }
  stats() {
    return { ...this.pool.stats(), skippedReadbacks: this.#missed };
  }
  destroy() {
    if (this.#destroyed) return;
    this.#destroyed = true;
    for (const buffer of this.#buffers) buffer.destroy();
    this.pool?.destroy();
    this.#available.length = 0;
    this.#buffers.length = 0;
    this.#ticket?.release(this.#device.queue.onSubmittedWorkDone());
  }
}
