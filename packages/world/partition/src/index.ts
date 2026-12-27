import type { Entity, Optional, Plugin, Step, World } from "@crystal/core";
import { BudgetError, type Memory, type Reservation, type Size } from "@crystal/resources";
import { type Cell, manifest, plan, sources, type Target } from "./plan.ts";

export { type Cell, cameraRelative, layer, type Source, source, type Target } from "./plan.ts";

export type Residency = Target | "loading" | "queued" | "blocked" | "failed";

export interface Context {
  cell: Cell;
  world: World;
  entities: readonly Entity[];
}

export interface PartitionOptions<T> {
  cells: readonly Cell[];
  cellSize: number;
  memory: Memory;
  maxLoads?: number;
  hysteresis?: number;
  load(cell: Cell, signal: AbortSignal): T | Promise<T>;
  activate(ctx: Context & { create(): Entity }, data: T): undefined;
  save?(ctx: Context): undefined;
  release?(data: T, cell: Cell): void | Promise<void>;
}

type Result<T> = { value: T } | { error: string | BudgetError };
interface Request<T> {
  controller: AbortController;
  lease: Optional<Reservation>;
  result?: Result<T>;
}
interface Row<T> {
  cell: Cell;
  visible: boolean;
  target: Target;
  priority: number;
  blocked: boolean;
  error: string;
  request?: Request<T>;
  entities?: Entity[];
}

function isPromise<T>(value: T | Promise<T>): value is Promise<T> {
  return typeof (value as Promise<T>)?.then === "function";
}

function message(reason: unknown) {
  return (String(reason) || "Cell operation failed").slice(0, 256);
}

function state<T>(row: Row<T>): Residency {
  if (row.error) return "failed";
  if (row.entities) return "active";
  if (row.request) return row.request.result && "value" in row.request.result ? "warm" : "loading";
  if (row.blocked) return "blocked";
  return row.target === "cold" ? "cold" : "queued";
}

export class Partition<T> implements Plugin<unknown> {
  readonly name = "partition";
  readonly systems = [
    { phase: "update" as const, run: ({ world }: Step<unknown>) => this.#advance(world) },
  ];
  #configuration: Optional<Omit<PartitionOptions<T>, "cells">>;
  readonly #rows: Row<T>[];
  readonly #limit: number;
  readonly #margin: number;
  readonly #pending = new Set<Promise<void>>();
  readonly #retiring = new Set<Promise<void>>();
  #world: Optional<World>;
  #closed = false;
  #canceled = 0;
  #lastError = "";

  constructor({ cells, ...options }: PartitionOptions<T>) {
    this.#limit = options.maxLoads ?? 4;
    this.#margin = options.hysteresis ?? 0;
    if (
      !Number.isSafeInteger(this.#limit) ||
      this.#limit < 1 ||
      !Number.isFinite(this.#margin) ||
      this.#margin < 0 ||
      !Number.isFinite(options.cellSize) ||
      options.cellSize <= 0
    )
      throw RangeError("Invalid partition options");
    this.#configuration = options;
    this.#rows = manifest(cells, options.cellSize).map((cell) => ({
      cell,
      visible: cell.layer === undefined,
      target: "cold",
      priority: 0,
      error: "",
      blocked: false,
    }));
  }

  get #options() {
    if (!this.#configuration) throw Error("Partition is closed");
    return this.#configuration;
  }

  #release(row: Row<T>, request: Request<T>, value: T) {
    try {
      const done = this.#options.release?.(value, row.cell);
      if (done) {
        const retirement = done.catch((error) => {
          this.#lastError = message(error);
        });
        this.#retiring.add(retirement);
        retirement.then(() => this.#retiring.delete(retirement));
        request.lease?.release(done);
      } else request.lease?.release();
    } catch (error) {
      request.lease?.release();
      this.#lastError = message(error);
    }
  }

  #drop(row: Row<T>) {
    const request = row.request;
    if (!request) return;
    delete row.request;
    if (!request.result) {
      this.#canceled++;
      request.controller.abort();
    } else if ("value" in request.result) this.#release(row, request, request.result.value);
    else request.lease?.release();
  }

  #load(row: Row<T>, request: Request<T>) {
    const loaded = this.#options.load(row.cell, request.controller.signal);
    if (!isPromise(loaded)) {
      request.result = { value: loaded };
      return;
    }
    const job = Promise.resolve(loaded).then(
      (value) => {
        if (row.request !== request) this.#release(row, request, value);
        else request.result = { value };
      },
      (reason) => {
        if (row.request === request)
          request.result = { error: reason instanceof BudgetError ? reason : message(reason) };
        else request.lease?.release();
      },
    );
    this.#pending.add(job);
    job.then(() => {
      this.#pending.delete(job);
      if (this.#closed && !this.#pending.size) this.#configuration = undefined;
    });
  }

  #capacity() {
    const { ram, vram } = this.#options.memory.status();
    const free = {
      ram: ram.limit - ram.pinned - ram.pending,
      vram: vram.limit - vram.pinned - vram.pending,
    };
    const recoverable = { ...free };
    const warm = this.#rows.filter((row) => row.target === "warm" && state(row) === "warm");
    for (const { cell } of warm) {
      recoverable.ram += cell.ram ?? 0;
      recoverable.vram += cell.vram ?? 0;
    }
    return { free, recoverable, warm };
  }

  #reclaim(cell: Cell, warm: Row<T>[], free: Required<Size>) {
    let cpu = (cell.ram ?? 0) - free.ram,
      gpu = (cell.vram ?? 0) - free.vram;
    warm.sort((a, b) => a.priority - b.priority);
    for (const victim of warm) {
      if (cpu <= 0 && gpu <= 0) break;
      const { ram = 0, vram = 0 } = victim.cell;
      if ((cpu > 0 && ram) || (gpu > 0 && vram)) {
        this.#drop(victim);
        victim.blocked = true;
        cpu -= ram;
        gpu -= vram;
      }
    }
  }

  #start(row: Row<T>) {
    try {
      const { ram = 0, vram = 0, id } = row.cell;
      const lease =
        ram || vram ? this.#options.memory.reserve(`Cell ${id}`, { ram, vram }) : undefined;
      const request = { lease, controller: new AbortController() };
      row.request = request;
      this.#load(row, request);
    } catch (error) {
      row.request?.lease?.release();
      delete row.request;
      if (error instanceof BudgetError) row.blocked = true;
      else row.error = message(error);
    }
  }

  #leave(world: World, row: Row<T>) {
    const { entities, cell } = row;
    if (!entities) return;
    delete row.entities;
    try {
      this.#options.save?.({ world, cell, entities });
    } catch (error) {
      this.#lastError = message(error);
    } finally {
      for (const id of entities) world.destroy(id);
    }
  }

  #commit(world: World, row: Row<T>) {
    const result = row.request?.result;
    if (!result || row.entities) return;
    if ("error" in result) {
      if (result.error instanceof BudgetError) row.blocked = true;
      else row.error = result.error;
      this.#drop(row);
      return;
    }
    if (row.target !== "active") return;
    const entities: number[] = [];
    let open = true;
    function create() {
      if (!open) throw Error("Entity creation outside cell activation");
      const entity = world.create();
      entities.push(entity);
      return entity;
    }
    try {
      this.#options.activate({ world, cell: row.cell, entities, create }, result.value);
      row.entities = entities;
    } catch (error) {
      row.error = message(error);
      for (const entity of entities) world.destroy(entity);
      this.#drop(row);
    } finally {
      open = false;
    }
  }

  #advance(world: World) {
    if (this.#closed || (this.#world && this.#world !== world))
      throw Error("Partition is closed or bound to another world");
    this.#world = world;
    const inputs = sources(world);
    for (const row of this.#rows) {
      Object.assign(
        row,
        plan(
          row.cell,
          this.#options.cellSize,
          this.#margin,
          inputs,
          row.request ? row.target : "cold",
        ),
      );
      row.blocked = false;
    }
    for (const row of this.#rows) {
      if (row.target !== "active") this.#leave(world, row);
      if (row.target === "cold") {
        this.#drop(row);
        row.error = "";
      }
    }
    for (const row of this.#rows) this.#commit(world, row);
    this.#schedule();
  }

  #schedule() {
    const candidates = this.#rows.filter(
      (row) => row.target !== "cold" && !row.request && !row.error && !row.blocked,
    );
    candidates.sort(
      (a, b) =>
        Number(b.target === "active") - Number(a.target === "active") || b.priority - a.priority,
    );
    let slots = this.#limit - this.#pending.size;
    if (!slots || !candidates.length) return;
    let budget = this.#capacity();
    for (const row of candidates) {
      const { ram = 0, vram = 0 } = row.cell;
      const limit = row.target === "active" ? budget.recoverable : budget.free;
      if (ram > limit.ram || vram > limit.vram) {
        row.blocked = true;
        continue;
      }
      if (ram > budget.free.ram || vram > budget.free.vram) {
        this.#reclaim(row.cell, budget.warm, budget.free);
        budget = this.#capacity();
      }
      this.#start(row);
      if (row.request) {
        for (const capacity of [budget.free, budget.recoverable]) {
          capacity.ram -= ram;
          capacity.vram -= vram;
        }
      }
      slots--;
      if (!slots) break;
    }
  }

  async settle() {
    await Promise.all(this.#pending);
    await Promise.all(this.#retiring);
  }

  proxies() {
    return this.#rows.filter((row) => row.visible && !row.entities).map((row) => row.cell);
  }

  stats() {
    const counts = { active: 0, warm: 0, loading: 0, cold: 0, blocked: 0, queued: 0, failed: 0 };
    for (const row of this.#rows) counts[state(row)]++;
    return {
      ...counts,
      total: this.#rows.length,
      pending: this.#pending.size,
      retiring: this.#retiring.size,
      canceled: this.#canceled,
      lastError: this.#lastError,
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
      throw RangeError("Invalid cell page");
    const items = this.#rows.slice(after, after + limit).map((row, i) => ({
      id: row.cell.id,
      x: row.cell.x,
      z: row.cell.z,
      layer: row.cell.layer ?? "",
      ram: row.cell.ram ?? 0,
      vram: row.cell.vram ?? 0,
      cursor: after + i + 1,
      state: state(row),
      target: row.target,
      priority: row.priority,
      proxy: row.visible && !row.entities,
      entities: row.entities?.length ?? 0,
      error: row.error,
    }));
    return { items, more: after + items.length < this.#rows.length };
  }

  retry(id: string) {
    const row = this.#rows.find((row) => row.cell.id === id);
    if (!row?.error || this.#closed) return false;
    row.error = "";
    return true;
  }

  dispose() {
    if (this.#closed) return;
    this.#closed = true;
    for (const row of this.#rows) {
      if (this.#world) this.#leave(this.#world, row);
      this.#drop(row);
    }
    this.#world = undefined;
    this.#rows.length = 0;
    // Late results still need the release callback until the final load settles.
    if (!this.#pending.size) this.#configuration = undefined;
  }
}
