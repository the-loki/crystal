import type { Optional, Plugin } from "@crystal/core";
import { BudgetError, type Lease, type Memory, type Reservation } from "@crystal/resources";
import { type AssetSource, load, prepare, shared } from "./storage.ts";

export type { AssetSource } from "./storage.ts";

interface Waiter<T> {
  accept(lease: Lease<T>): void;
  reject(error: unknown): void;
}
interface Entry<T> {
  id: string;
  source: ReturnType<typeof prepare<T>>;
  waiting: Set<Waiter<T>>;
  job?: { controller: AbortController; done: Promise<void> };
  current?: ReturnType<typeof shared<T>>;
  pin?: Waiter<T> | Lease<T>;
  retiring: boolean;
  attempts: number;
  failure: "" | "budget" | "load";
}

export class Assets<T> implements Plugin<unknown> {
  readonly name = "assets";
  readonly systems = [];
  readonly #memory: Memory;
  readonly #limit: number;
  readonly #entries = new Map<string, Entry<T>>();
  readonly #queue = new Set<Entry<T>>();
  readonly #running = new Set<Promise<void>>();
  readonly #retiring = new Set<Promise<void>>();
  #canceled = 0;
  #cleanupErrors = 0;
  #closed = false;

  constructor({ memory, maxLoads = 4 }: { memory: Memory; maxLoads?: number }) {
    if (!Number.isSafeInteger(maxLoads) || maxLoads < 1)
      throw RangeError("Invalid asset concurrency");
    this.#memory = memory;
    this.#limit = maxLoads;
  }

  register(id: string, source: AssetSource<T>) {
    if (this.#closed) throw Error("Asset registry was disposed");
    if (!id.trim() || id.length > 128 || this.#entries.has(id))
      throw Error("Invalid or duplicate asset ID");
    this.#entries.set(id, {
      id,
      source: prepare(source),
      waiting: new Set(),
      retiring: false,
      attempts: 0,
      failure: "",
    });
    return this;
  }

  async acquire(id: string, signal?: AbortSignal): Promise<Lease<T>> {
    if (this.#closed) throw Error("Asset registry was disposed");
    signal?.throwIfAborted();
    const row = this.#entries.get(id);
    if (!row) throw Error("Unknown asset ID");
    if (row.current) return row.current.acquire();
    return new Promise((resolve, reject) => {
      const cancel = () => this.#cancel(row, waiter, signal?.reason);
      const detach = () => {
        row.waiting.delete(waiter);
        signal?.removeEventListener("abort", cancel);
      };
      const waiter: Waiter<T> = {
        accept(lease) {
          detach();
          resolve(lease);
        },
        reject(reason) {
          detach();
          reject(reason);
        },
      };
      signal?.addEventListener("abort", cancel, { once: true });
      this.#join(row, waiter);
    });
  }

  #join(row: Entry<T>, waiter: Waiter<T>) {
    row.waiting.add(waiter);
    if (!row.job || row.job.controller.signal.aborted) this.#queue.add(row);
    this.#pump();
  }

  #cancel(row: Entry<T>, waiter: Waiter<T>, reason: unknown) {
    this.#canceled++;
    waiter.reject(reason);
    if (!row.waiting.size) {
      this.#queue.delete(row);
      row.job?.controller.abort();
    }
  }

  #pin(id: string, retry: boolean) {
    const row = this.#entries.get(id);
    if (this.#closed || !row || row.pin || Boolean(row.failure) !== retry) return false;
    if (row.current) {
      row.pin = row.current.acquire();
      return true;
    }
    const waiter: Waiter<T> = {
      accept(lease) {
        row.waiting.delete(waiter);
        row.pin = lease;
      },
      reject() {
        row.waiting.delete(waiter);
        delete row.pin;
      },
    };
    row.pin = waiter;
    this.#join(row, waiter);
    return true;
  }

  prefetch(id: string) {
    return this.#pin(id, false);
  }

  retry(id: string) {
    return this.#pin(id, true);
  }

  release(id: string) {
    const row = this.#entries.get(id);
    if (!row?.pin) return false;
    const pin = row.pin;
    delete row.pin;
    if ("release" in pin) pin.release();
    else this.#cancel(row, pin, undefined);
    return true;
  }

  #pump() {
    if (this.#closed) return;
    for (const row of this.#queue) {
      if (this.#running.size >= this.#limit) break;
      if (row.job || row.retiring) continue;
      this.#queue.delete(row);
      const controller = new AbortController();
      const done = Promise.resolve().then(() => this.#read(row, controller.signal));
      row.job = { controller, done };
      this.#running.add(done);
      row.failure = "";
      row.attempts++;
    }
  }

  async #read(row: Entry<T>, signal: AbortSignal) {
    try {
      const { value, claim } = await load(row.source, row.id, this.#memory, signal);
      if (signal.aborted) return this.#drop(row, value, claim);
      row.current = shared(value, (wait) => this.#drop(row, value, claim, wait));
      for (const waiter of row.waiting) waiter.accept(row.current.acquire());
    } catch (error) {
      if (signal.aborted) return;
      row.failure = error instanceof BudgetError ? "budget" : "load";
      for (const waiter of row.waiting) waiter.reject(error);
    } finally {
      if (row.job) this.#running.delete(row.job.done);
      delete row.job;
      this.#pump();
    }
  }

  #drop(row: Entry<T>, value: T, claim: Optional<Reservation>, wait?: Promise<unknown>) {
    delete row.current;
    if (this.#closed) this.#entries.delete(row.id);
    row.retiring = true;
    const clean = () => row.source.dispose?.(value);
    let done: Optional<Promise<void>>;
    try {
      const task = wait ? wait.then(clean) : clean();
      if (task)
        done = task.catch(() => {
          this.#cleanupErrors++;
        });
    } catch {
      this.#cleanupErrors++;
    }
    claim?.release(done);
    if (!done) {
      row.retiring = false;
      this.#pump();
      return;
    }
    this.#retiring.add(done);
    done.then(() => {
      this.#retiring.delete(done);
      row.retiring = false;
      this.#pump();
    });
  }

  stats() {
    const counts = { ready: 0, failed: 0, waiting: 0, leases: 0, prefetched: 0 };
    for (const row of this.#entries.values()) {
      if (row.pin) counts.prefetched++;
      if (row.current) counts.ready++;
      if (row.failure) counts.failed++;
      counts.leases += row.current?.refs ?? 0;
      counts.waiting += row.waiting.size;
    }
    return {
      ...counts,
      registered: this.#entries.size,
      loading: this.#running.size,
      queued: this.#queue.size,
      retiring: this.#retiring.size,
      canceled: this.#canceled,
      cleanupErrors: this.#cleanupErrors,
      closed: this.#closed,
    };
  }

  list({ after = 0, limit = 32 } = {}) {
    if (
      !Number.isSafeInteger(after) ||
      after < 0 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 128
    )
      throw RangeError("Invalid asset page");
    const items = [];
    let cursor = 0;
    for (const row of this.#entries.values()) {
      if (++cursor <= after) continue;
      items.push({
        cursor,
        id: row.id,
        attempts: row.attempts,
        prefetched: !!row.pin,
        failure: row.failure,
        leases: row.current?.refs ?? 0,
        waiting: row.waiting.size,
        loading: !!row.job,
        queued: this.#queue.has(row),
        retiring: row.retiring,
        staging: { ...row.source.staging },
        resident: { ...row.source.resident },
      });
      if (items.length === limit) break;
    }
    return { items, more: after + items.length < this.#entries.size };
  }

  async settle() {
    while (this.#running.size || this.#retiring.size)
      await Promise.all([...this.#running, ...this.#retiring]);
  }

  dispose() {
    if (this.#closed) return;
    this.#closed = true;
    this.#queue.clear();
    for (const row of this.#entries.values()) {
      this.release(row.id);
      for (const waiter of row.waiting) waiter.reject(Error("Asset registry was disposed"));
      row.job?.controller.abort();
      if (!row.current) this.#entries.delete(row.id);
    }
  }
}
