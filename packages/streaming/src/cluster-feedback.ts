import type { Optional } from "@crystal/core";
import { onFrameAbort } from "@crystal/gpu";
import { counters } from "./cluster-table.ts";

interface Pending {
  buffer: GPUBuffer;
  serial: number;
}
export function samples() {
  return { meshlets: 0, pages: 0, triangles: 0, fallback: 0 };
}
export type Samples = ReturnType<typeof samples>;

// The current cut never waits for a CPU round trip. A submitted copy is mapped on
// the next frame or on an explicit inspection after queue submission.
export class ClusterFeedback {
  private pending: Optional<Pending>;
  private readonly reading = new Set<Promise<void>>();
  private serial = 0;
  private closed = false;
  private readonly ring: GPUBuffer[];
  readonly values: Uint32Array;
  private readonly feed: () => void;
  completed = 0;
  skipped = 0;
  errors = 0;

  constructor(ring: GPUBuffer[], feed: () => void) {
    this.ring = ring;
    this.values = new Uint32Array(ring[0].size / 4);
    this.feed = feed;
  }

  capture(encoder: GPUCommandEncoder, args: GPUBuffer) {
    this.begin();
    const buffer = this.ring.find((b) => b.mapState === "unmapped");
    if (!buffer) {
      this.skipped++;
      return;
    }
    encoder.copyBufferToBuffer(args, 0, buffer, 0, args.size);
    const job = { buffer, serial: ++this.serial };
    this.pending = job;
    onFrameAbort(encoder, () => {
      if (this.pending === job) this.pending = undefined;
    });
  }

  private begin() {
    if (!this.pending) return;
    const job = this.pending;
    this.pending = undefined;
    const work = this.map(job)
      .catch(() => {
        if (!this.closed) this.errors++;
      })
      .finally(() => this.reading.delete(work));
    this.reading.add(work);
  }
  private async map({ buffer, serial }: Pending) {
    await buffer.mapAsync(GPUMapMode.READ);
    if (this.closed) return;
    try {
      if (serial <= this.completed) return;
      this.values.set(new Uint32Array(buffer.getMappedRange()));
      this.completed = serial;
      this.feed();
    } finally {
      buffer.unmap();
    }
  }
  async collect() {
    this.begin();
    await Promise.all(this.reading);
  }

  add(result: Samples, side: 0 | 1) {
    const v = this.values;
    result.meshlets += v[1 + 4 * side];
    result.pages += v[8 + side];
    result.triangles += v[10 + side];
    result.fallback += v[12 + side];
  }
  merge(priorities: Uint32Array) {
    for (let i = 0; i < priorities.length; i++)
      priorities[i] = Math.max(priorities[i], this.values[counters + i]);
  }
  destroy() {
    this.closed = true;
    this.pending = undefined;
  }
}
