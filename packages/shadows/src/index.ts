import type { Optional } from "@crystal/core";
import { pageCount } from "@crystal/pages";
import type { ShadowFrame, ShadowMap, ShadowPass, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { ShadowCache } from "./cache.ts";
import { gpu } from "./gpu.ts";
import { Feedback, priorities } from "./requests.ts";
import { shader } from "./shader.ts";

export interface ShadowOptions {
  maxLevel?: number;
  pageSize?: number;
  capacity?: number;
  maxWrites?: number;
  feedback?: "fragment" | "depth";
  /** Align a moving sun volume to a page grid and reuse overlapping world cells. */
  snapLevel?: number;
}

function writeBudget(value: number) {
  if (!Number.isSafeInteger(value) || value < 1) throw RangeError("Invalid shadow write budget");
  return value;
}

function options({
  maxLevel = 5,
  pageSize = 128,
  capacity = Math.min(64, pageCount(maxLevel)),
  maxWrites = 8,
  feedback = "fragment",
  snapLevel,
}: ShadowOptions) {
  if (feedback !== "depth" && feedback !== "fragment")
    throw RangeError("Invalid shadow feedback source");
  const total = pageCount(maxLevel);
  if (!Number.isSafeInteger(pageSize) || pageSize < 4) throw RangeError("Invalid shadow page size");
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > total)
    throw RangeError("Invalid shadow capacity");
  if (
    snapLevel !== undefined &&
    (!Number.isInteger(snapLevel) || snapLevel < 1 || snapLevel > maxLevel)
  )
    throw RangeError("Invalid shadow snap level");
  return {
    maxLevel,
    pageSize,
    capacity,
    maxWrites: writeBudget(maxWrites),
    feedback,
    snapLevel: snapLevel ?? 0,
  };
}

export class VirtualShadows implements ShadowMap {
  readonly wgsl: string;
  readonly receiverNormal = true;
  readonly #options: Required<ShadowOptions>;
  #gpu: Optional<ReturnType<typeof gpu>>;
  #feedback = new Feedback();
  #cache: Optional<ShadowCache>;
  #writes = 0;

  constructor(settings: ShadowOptions = {}) {
    this.#options = options(settings);
    this.wgsl = shader(
      this.#options.pageSize,
      this.#options.maxLevel,
      this.#options.feedback === "fragment",
    );
  }

  create(device: GPUDevice, memory?: Memory): ShadowPass {
    if (this.#gpu) throw Error("Virtual shadows already attached");
    const resources = gpu(device, this.#options, memory);
    this.#gpu = resources;
    const feedback = new Feedback();
    const cache = new ShadowCache(resources.table, this.#options.pageSize, memory);
    this.#cache = cache;
    this.#feedback = feedback;
    this.#writes = 0;
    const resolution = this.#options.pageSize * 2 ** this.#options.maxLevel;
    return {
      ...resources,
      alignProjection: (light) => {
        const { snapLevel } = this.#options;
        if (!snapLevel) return;
        const step = 2 / 2 ** snapLevel;
        light[12] = Math.round(light[12] / step) * step;
        light[13] = Math.round(light[13] / step) * step;
        // Depth must be identical on retained pages, including during vertical motion.
        light[14] = Math.round(light[14] * 4) / 4;
      },
      resolution,
      defaultBias: Math.min(0.00035, 0.25 / resolution),
      record: (frame: ShadowFrame) => {
        feedback.begin();
        try {
          const translate = cache.update(frame);
          if (translate) feedback.reset(device, resources.table, translate);
          const wanted = priorities(feedback.ids, this.#options.capacity - 1, frame);
          const writes = resources.table.update(wanted, this.#options.maxWrites);
          for (const page of writes) {
            resources.render(page, frame, cache.include(page.id, frame));
            cache.mark(page);
          }
          this.#writes = writes.length;
        } catch (error) {
          cache.destroy();
          cache.invalidate();
          feedback.clear();
          this.#writes = 0;
          throw error;
        }
      },
      abort: () => {
        cache.invalidate();
        feedback.clear();
        this.#writes = 0;
      },
      capture: (encoder) => {
        feedback.capture(resources.table, encoder);
      },
      destroy: () => {
        if (this.#gpu !== resources) return;
        cache.destroy();
        this.#cache = undefined;
        resources.destroy();
        this.#gpu = undefined;
        feedback.destroy();
      },
    };
  }

  invalidate() {
    this.#cache?.invalidate();
    this.#feedback.clear();
  }

  collect() {
    return this.#feedback.collect();
  }

  setWriteBudget(maxWrites: number) {
    this.#options.maxWrites = writeBudget(maxWrites);
  }

  probe(position: Vec3) {
    if (!this.#cache) throw Error("Virtual shadows detached");
    return this.#cache.probe(position, this.#options.pageSize);
  }

  stats() {
    if (!this.#gpu || !this.#cache) throw Error("Virtual shadows detached");
    const { table, vram } = this.#gpu;
    const { maxLevel, maxWrites, pageSize, snapLevel } = this.#options;
    let fallback = 0;
    for (const id of this.#feedback.ids) if (!table.pool.table[id]) fallback++;
    return {
      ...table.stats(),
      ...this.#cache.stats(),
      maxLevel,
      maxWrites,
      pageSize,
      ...(snapLevel ? { snapLevel } : {}),
      vram,
      writes: this.#writes,
      fallback,
      feedback: this.#feedback.ids.length,
      feedbackSource: this.#options.feedback,
      feedbackErrors: this.#feedback.errors,
    };
  }
}
