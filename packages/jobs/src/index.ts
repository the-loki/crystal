import type { Optional, Plugin } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import { measure } from "./payload.ts";

export interface JobsOptions {
  url: URL;
  memory: Memory;
  workers?: number;
  maxQueue?: number;
  idleMs?: number;
  workerBytes?: number;
  timeoutMs?: number;
}
export interface JobOptions {
  signal?: AbortSignal;
  transfer?: readonly ArrayBuffer[];
  bytes?: number;
  timeoutMs?: number;
}
export interface JobResult<T> {
  id: number;
  value: T;
}

type Outcome = "completed" | "canceled" | "failed" | "timedOut";

interface Slot {
  worker: Worker;
  lease: Reservation;
  busy: boolean;
  idle?: ReturnType<typeof setTimeout>;
}
interface Task<Input, Output> {
  id: number;
  bytes: number;
  slot?: Slot;
  payload?: { input: Input; transfer: ArrayBuffer[] };
  lease: Optional<Reservation>;
  timer: ReturnType<typeof setTimeout>;
  detach?: () => void;
  resolve(value: JobResult<Output>): void;
  reject(error: unknown): void;
}

function check(n: number, min: number, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw RangeError("Invalid job limit or byte count");
  return n;
}

function config({
  url,
  workers = 2,
  maxQueue = 32,
  idleMs = 30000,
  workerBytes = 8 * 1024 ** 2,
  timeoutMs = 30000,
}: JobsOptions) {
  const path = new URL(url.href);
  if (
    !["http:", "https:"].includes(path.protocol) ||
    path.origin !== globalThis.location?.origin ||
    path.username ||
    path.password
  )
    throw TypeError("Expected a trusted same-origin worker URL");
  return {
    url: path.href,
    workers: check(workers, 1, 16),
    maxQueue: check(maxQueue, 0),
    idleMs: check(idleMs, 1, 2147483647),
    workerBytes: check(workerBytes, 1),
    timeoutMs: check(timeoutMs, 1, 2147483647),
  };
}

export class Jobs<Input, Output> implements Plugin<unknown> {
  readonly name = "jobs";
  readonly systems = [];
  readonly #settings;
  readonly #workers = new Set<Slot>();
  readonly #tasks = new Map<number, Task<Input, Output>>();
  readonly #counts = { completed: 0, canceled: 0, timedOut: 0, failed: 0 };
  #memory: Optional<Memory>;
  #next = 1;
  #running = 0;
  #pumping = false;

  constructor(options: JobsOptions) {
    this.#settings = config(options);
    this.#memory = options.memory;
  }

  async run(input: Input, options: JobOptions = {}): Promise<JobResult<Output>> {
    const memory = this.#memory;
    if (!memory) throw Error("Job pool was disposed");
    const { workers, maxQueue, workerBytes } = this.#settings;
    const { signal, bytes: extra = 0, timeoutMs = this.#settings.timeoutMs } = options;
    signal?.throwIfAborted();
    check(timeoutMs, 1, 2147483647);
    if (this.#tasks.size >= workers + maxQueue) throw RangeError("Job queue full");
    const transfer = [...(options.transfer ?? [])];
    const { bytes, buffers } = measure(input, transfer, check(extra, 0));
    check(bytes, 0);
    if (this.#running === this.#workers.size && this.#running < workers)
      memory.reserve("Worker startup and job", { ram: bytes + workerBytes }).release();
    const lease = bytes ? memory.reserve("Job payload and scratch", { ram: bytes }) : undefined;
    try {
      signal?.throwIfAborted();
      if (!this.#memory) throw Error("Job pool was disposed");
      // Copy non-transferred inputs once. The queued snapshot owns every buffer it forwards.
      const payload = structuredClone({ input, transfer: buffers }, { transfer });
      const id = this.#next++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => this.#finish(task, "timedOut", new DOMException("Job timed out", "TimeoutError")),
          timeoutMs,
        );
        const task: Task<Input, Output> = { id, bytes, payload, lease, timer, resolve, reject };
        this.#tasks.set(id, task);
        if (signal) {
          const abort = () => this.#finish(task, "canceled", signal.reason);
          task.detach = () => signal.removeEventListener("abort", abort);
          signal.addEventListener("abort", abort, { once: true });
          if (signal.aborted) return abort();
        }
        this.#pump();
      });
    } catch (error) {
      lease?.release();
      throw error;
    }
  }

  #slot(memory: Memory) {
    for (const slot of this.#workers) if (!slot.busy) return slot;
    const lease = memory.reserve("Job worker estimate", { ram: this.#settings.workerBytes });
    try {
      const worker = new Worker(this.#settings.url, { type: "module" });
      const slot = { worker, lease, busy: false };
      this.#workers.add(slot);
      return slot;
    } catch (error) {
      lease.release();
      throw error;
    }
  }

  #start(task: Task<Input, Output>, slot: Slot) {
    clearTimeout(slot.idle);
    task.slot = slot;
    this.#running++;
    slot.busy = true;
    const { worker } = slot;
    const fail = (error: unknown) => this.#finish(task, "failed", error);
    worker.onerror = (event) => {
      event.preventDefault();
      fail(Error(event.message || "Worker failed"));
    };
    worker.onmessageerror = () => fail(Error("Unreadable worker reply"));
    worker.onmessage = ({ data }) => {
      if (data?.id !== task.id) return fail(Error("Invalid worker reply"));
      if (typeof data.error === "string") return fail(Error(data.error));
      if (!("value" in data)) return fail(Error("Invalid worker reply"));
      this.#finish(task, "completed", data.value);
    };
    const payload = task.payload;
    if (!payload) throw Error("Job already dispatched");
    delete task.payload;
    worker.postMessage({ id: task.id, input: payload.input }, payload.transfer);
  }

  #pump() {
    if (!this.#memory || this.#pumping) return;
    this.#pumping = true;
    try {
      for (const task of this.#tasks.values()) {
        if (this.#running === this.#settings.workers) break;
        if (task.slot) continue;
        try {
          this.#start(task, this.#slot(this.#memory));
        } catch (error) {
          this.#finish(task, "failed", error);
        }
      }
    } finally {
      this.#pumping = false;
    }
  }

  #stop(slot: Slot) {
    clearTimeout(slot.idle);
    slot.worker.terminate();
    slot.lease.release();
    this.#workers.delete(slot);
  }

  #finish(task: Task<Input, Output>, outcome: Outcome, value: unknown) {
    if (!this.#tasks.delete(task.id)) return;
    clearTimeout(task.timer);
    task.detach?.();
    task.lease?.release();
    if (task.slot) {
      const { worker } = task.slot;
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      this.#running--;
      task.slot.busy = false;
      const slot = task.slot;
      if (outcome !== "completed") this.#stop(slot);
      else slot.idle = setTimeout(() => this.#stop(slot), this.#settings.idleMs);
    }
    this.#counts[outcome]++;
    if (outcome === "completed") task.resolve({ id: task.id, value: value as Output });
    else task.reject(value);
    this.#pump();
  }

  cancel(id: number) {
    const task = this.#tasks.get(id);
    if (!task) return false;
    this.#finish(task, "canceled", new DOMException("Job canceled", "AbortError"));
    return true;
  }

  stats() {
    let bytes = this.#workers.size * this.#settings.workerBytes;
    for (const task of this.#tasks.values()) bytes += task.bytes;
    return {
      ...this.#counts,
      workers: this.#workers.size,
      running: this.#running,
      queued: this.#tasks.size - this.#running,
      bytes,
      closed: !this.#memory,
    };
  }

  list({ after = 0, limit = 32 } = {}) {
    check(after, 0);
    check(limit, 1, 128);
    const items = [];
    for (const { id, bytes, slot } of this.#tasks.values()) {
      if (id <= after) continue;
      if (items.length === limit) return { items, more: true };
      items.push({ id, bytes, state: slot ? "running" : "queued" });
    }
    return { items, more: false };
  }

  trim() {
    for (const slot of this.#workers) if (!slot.busy) this.#stop(slot);
  }

  dispose() {
    this.#memory = undefined;
    for (const task of this.#tasks.values())
      this.#finish(task, "canceled", Error("Job pool was disposed"));
    this.trim();
  }
}
