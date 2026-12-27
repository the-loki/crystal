import type { Nullable, Optional } from "@crystal/core";
import type { GPUFrame, Surface } from "@crystal/gpu";
import type { PassClock } from "@crystal/graph";
import { BudgetError, type Memory } from "@crystal/resources";

const maxPasses = 64;
const count = 2 + maxPasses * 2;
const bytes = count * BigUint64Array.BYTES_PER_ELEMENT;

export type TimingMode = "disabled" | "lost" | Surface["gpuTiming"];
export interface GPUSummary {
  status:
    | Exclude<TimingMode, "available">
    | "no-frame"
    | "budget"
    | "busy"
    | "pending"
    | "ready"
    | "failed"
    | "invalid";
  ms: Nullable<number>;
  passes: number;
  skipped: number;
}

export interface TimedPass {
  plugin: string;
  parent: number;
  name: string;
  kind: "render" | "compute";
  ms: Nullable<number>;
}

export interface Measurement extends PassClock {
  plugin: string;
  end(): void;
  cancel(): void;
}

function allocate(device: GPUDevice, memory: Memory) {
  const label = "Frame timestamps";
  // Query results, resolve buffer, staging buffer and the mapped host range.
  const budget = memory.reserve(label, { vram: bytes * 3, ram: bytes });
  let queries: Optional<GPUQuerySet>;
  let resolve: Optional<GPUBuffer>;
  try {
    queries = device.createQuerySet({ label, type: "timestamp", count });
    resolve = device.createBuffer({
      label,
      size: bytes,
      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    });
    const read = device.createBuffer({
      label,
      size: bytes,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    return { queries, resolve, read, budget, busy: false };
  } catch (error) {
    queries?.destroy();
    resolve?.destroy();
    budget.release();
    throw error;
  }
}

type Slot = ReturnType<typeof allocate>;

function duration(values: BigUint64Array, index: number) {
  const ns = values[index + 1] - values[index];
  return ns < 0n || ns > Number.MAX_SAFE_INTEGER ? null : Number(ns) / 1e6;
}

async function readback(slot: Slot, summary: GPUSummary, passes: TimedPass[]) {
  try {
    await slot.read.mapAsync(GPUMapMode.READ);
    const values = new BigUint64Array(slot.read.getMappedRange());
    summary.ms = duration(values, 0);
    summary.status = summary.ms === null ? "invalid" : "ready";
    for (let i = 0; i < passes.length; i++) passes[i].ms = duration(values, 2 + i * 2);
  } catch {
    summary.status = "failed";
  } finally {
    slot.read.unmap();
    slot.busy = false;
  }
}

function measure(
  slot: Slot,
  frame: GPUFrame,
  summary: GPUSummary,
  passes: TimedPass[],
): Measurement {
  const { encoder } = frame;
  const querySet = slot.queries;
  let submitted = false;
  // The two empty boundary passes enclose even uninstrumented draw commands.
  encoder
    .beginComputePass({
      label: "Frame start",
      timestampWrites: { querySet, endOfPassWriteIndex: 0 },
    })
    .end();
  slot.busy = true;
  summary.status = "pending";
  frame.afterSubmit(() => {
    submitted = true;
    void readback(slot, summary, passes);
  });
  return {
    encoder,
    plugin: "",
    write(name, kind, parent) {
      if (passes.length === maxPasses) {
        summary.skipped++;
        return;
      }
      const first = 2 + passes.length * 2;
      passes.push({ name: name.slice(0, 128), kind, plugin: this.plugin, parent, ms: null });
      summary.passes++;
      return { querySet, beginningOfPassWriteIndex: first, endOfPassWriteIndex: first + 1 };
    },
    end() {
      encoder
        .beginComputePass({
          label: "Frame end",
          timestampWrites: { querySet, beginningOfPassWriteIndex: 1 },
        })
        .end();
      const length = 2 + passes.length * 2;
      encoder.resolveQuerySet(querySet, 0, length, slot.resolve, 0);
      encoder.copyBufferToBuffer(slot.resolve, 0, slot.read, 0, length * 8);
    },
    cancel() {
      if (submitted) return;
      summary.status = "failed";
      slot.busy = false;
    },
  };
}

export class GPUTimer {
  #slots: Slot[] = [];
  #device: GPUDevice;
  #memory: Memory;
  readonly limit: number;

  constructor(device: GPUDevice, memory: Memory, limit: number) {
    this.limit = limit;
    this.#device = device;
    this.#memory = memory;
  }

  begin(frame: GPUFrame, summary: GPUSummary, passes: TimedPass[]) {
    let slot = this.#slots.find((s) => !s.busy);
    if (!slot) {
      if (this.#slots.length >= this.limit) {
        summary.status = "busy";
        return;
      }
      try {
        slot = allocate(this.#device, this.#memory);
        this.#slots.push(slot);
      } catch (error) {
        summary.status = error instanceof BudgetError ? "budget" : "failed";
        return;
      }
    }
    return measure(slot, frame, summary, passes);
  }

  dispose() {
    const done = this.#slots.some((s) => s.busy)
      ? this.#device.queue.onSubmittedWorkDone()
      : undefined;
    for (const slot of this.#slots) {
      slot.read.destroy();
      slot.resolve.destroy();
      slot.queries.destroy();
      slot.budget.release(slot.busy ? done : undefined);
    }
    this.#slots = [];
  }
}
