import type { Optional } from "@crystal/core";
import { pageAt } from "@crystal/pages";
import { BudgetError, type Memory, type Reservation } from "@crystal/resources";
import { type TileSource, tileBytes } from "./tiles.ts";

interface Prepared {
  data: Uint8Array;
  ticket: Optional<Reservation>;
}

export class TileRequests {
  #ready = new Map<number, Prepared>();
  #pending = new Map<number, AbortController>();
  #failed = new Map<number, string>();
  #jobs = new Set<Promise<void>>();
  #source: TileSource;
  #memory: Optional<Memory>;
  #max: number;
  #bytes: number;
  #denied = 0;

  constructor(source: TileSource, maxLoads: number, memory?: Memory) {
    if (!Number.isSafeInteger(maxLoads) || maxLoads < 1)
      throw RangeError("Invalid tile load limit");
    this.#max = maxLoads;
    this.#source = source;
    this.#memory = memory;
    this.#bytes = tileBytes(source.tileSize);
  }
  #prune(wanted: ReadonlySet<number>) {
    for (const [id, controller] of this.#pending) {
      if (wanted.has(id)) continue;
      this.#pending.delete(id);
      controller.abort();
    }
    for (const id of this.#ready.keys()) if (!wanted.has(id)) this.consume(id);
    for (const id of this.#failed.keys()) if (!wanted.has(id)) this.#failed.delete(id);
  }
  async #run(id: number, signal: AbortSignal, ticket: Optional<Reservation>) {
    try {
      const data = await this.#source.load(pageAt(id), signal);
      if (signal.aborted) return;
      if (data.byteLength !== this.#bytes) throw RangeError("Tile has the wrong byte length");
      this.#ready.set(id, { data, ticket });
      ticket = undefined;
    } catch (error) {
      if (!signal.aborted) this.#failed.set(id, String(error).slice(0, 160));
    } finally {
      if (!signal.aborted) this.#pending.delete(id);
      ticket?.release();
    }
  }
  request(ids: Iterable<number>) {
    const wanted = new Set(ids);
    this.#prune(wanted);
    for (const id of wanted) {
      if (this.#jobs.size + this.#ready.size >= this.#max) break;
      if (this.#pending.has(id) || this.#ready.has(id) || this.#failed.has(id)) continue;
      let ticket: Optional<Reservation>;
      try {
        ticket = this.#memory?.reserve("Virtual texture transfer", { ram: this.#bytes });
      } catch (error) {
        if (!(error instanceof BudgetError)) throw error;
        this.#denied++;
        break;
      }
      const controller = new AbortController();
      this.#pending.set(id, controller);
      const job = this.#run(id, controller.signal, ticket);
      this.#jobs.add(job);
      job.then(() => this.#jobs.delete(job));
    }
  }
  wait() {
    return Promise.all(this.#jobs);
  }
  has(id: number) {
    return this.#ready.has(id);
  }
  get(id: number) {
    const item = this.#ready.get(id);
    if (!item) throw Error("Tile is not ready");
    return item.data;
  }
  consume(id: number) {
    this.#ready.get(id)?.ticket?.release();
    this.#ready.delete(id);
  }
  retry() {
    this.#failed.clear();
  }
  stats() {
    return {
      loading: this.#jobs.size,
      ready: this.#ready.size,
      failed: this.#failed.size,
      lastError: this.#failed.values().next().value ?? "",
      denied: this.#denied,
    };
  }
}
