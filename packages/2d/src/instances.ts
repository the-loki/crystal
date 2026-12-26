import type { Optional } from "@crystal/core";
import { BudgetError, type Memory, type Reservation } from "@crystal/resources";
import { stride } from "./pipeline.ts";

const minimum = 128 * stride * Float32Array.BYTES_PER_ELEMENT;
const quietFrames = 30;
interface Slot {
  buffer: GPUBuffer;
  reservation: Optional<Reservation>;
  quiet: number;
  lastUse: number;
}

export class Instances {
  #device: GPUDevice;
  #memory: Optional<Memory>;
  #slots: Slot[] = [];
  #encoder: Optional<GPUCommandEncoder>;
  #next = 0;
  #frame = 0;
  #peak = 0;
  #quiet = 0;
  #ram: Optional<Reservation>;
  data = new Float32Array(0);

  constructor(device: GPUDevice, memory?: Memory) {
    this.#device = device;
    this.#memory = memory;
  }

  #retire(slot: Slot) {
    slot.buffer.destroy();
    slot.reservation?.release(this.#device.queue.onSubmittedWorkDone());
  }

  #clear() {
    this.#ram?.release();
    this.#ram = undefined;
    this.data = new Float32Array(0);
    this.#quiet = 0;
  }

  begin(encoder: GPUCommandEncoder) {
    if (this.#encoder === encoder) return;
    this.#encoder = encoder;
    this.#frame++;
    this.#next = 0;
    // Staging is shared, so measure the largest pass on each encoder.
    const small =
      this.#peak === 0 ||
      (this.data.byteLength > minimum && this.#peak * 4 <= this.data.byteLength);
    this.#quiet = small ? this.#quiet + 1 : 0;
    if (this.#quiet >= quietFrames && this.data.length) this.#clear();
    this.#peak = 0;
    while (this.#slots.length) {
      const last = this.#slots[this.#slots.length - 1];
      if (this.#frame - last.lastUse <= quietFrames) break;
      this.#retire(last);
      this.#slots.pop();
    }
  }

  #allocate(bytes: number, size: number, old: Optional<Slot>, replace: boolean): Slot {
    const stage = this.data.byteLength < bytes;
    const vram = replace ? this.#memory?.reserve("Sprite instances", { vram: size }) : undefined;
    let ram: Optional<Reservation>;
    try {
      if (stage) ram = this.#memory?.reserve("Sprite upload", { ram: size });
      const data = stage ? new Float32Array(size / 4) : this.data;
      const slot =
        old && !replace
          ? old
          : {
              buffer: this.#device.createBuffer({
                label: "Sprite instances",
                size,
                usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
              }),
              reservation: vram,
              quiet: 0,
              lastUse: this.#frame,
            };
      if (stage) {
        this.#ram?.release();
        this.#ram = ram;
        this.data = data;
      }
      if (old && replace) this.#retire(old);
      return slot;
    } catch (error) {
      ram?.release();
      vram?.release();
      throw error;
    }
  }

  #fit(bytes: number, old: Optional<Slot>) {
    const limit = this.#device.limits.maxBufferSize;
    if (bytes > limit) throw RangeError("Sprite batch exceeds maxBufferSize.");
    const current = old?.buffer.size ?? 0;
    if (old) old.quiet = current > minimum && bytes * 4 <= current ? old.quiet + 1 : 0;
    const shrink = old && old.quiet >= quietFrames;
    const replace = current < bytes || !!shrink;
    if (old && !replace && this.data.byteLength >= bytes) return old;
    const size = Math.min(limit, Math.max(minimum, bytes, current < bytes ? current * 2 : 0));
    try {
      return this.#allocate(bytes, size, old, replace);
    } catch (error) {
      if (!(error instanceof BudgetError)) throw error;
      if (shrink && old) {
        old.quiet = 0;
        if (this.data.byteLength >= bytes) return old;
        return this.#allocate(bytes, bytes, old, false);
      }
      if (size === bytes) throw error;
      return this.#allocate(bytes, bytes, old, replace);
    }
  }

  acquire(bytes: number) {
    const slot = this.#fit(bytes, this.#slots[this.#next]);
    slot.lastUse = this.#frame;
    this.#slots[this.#next++] = slot;
    this.#peak = Math.max(this.#peak, bytes);
    return slot.buffer;
  }

  destroy() {
    for (const slot of this.#slots) this.#retire(slot);
    this.#slots.length = 0;
    this.#clear();
    this.#encoder = undefined;
  }
}
