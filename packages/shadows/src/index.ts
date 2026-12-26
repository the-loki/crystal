import type { Optional } from "@crystal/core";
import { pageCount } from "@crystal/pages";
import type { ShadowFrame, ShadowMap, ShadowPass } from "@crystal/renderer";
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
}

function options({
  maxLevel = 5,
  pageSize = 128,
  capacity = Math.min(64, pageCount(maxLevel)),
  maxWrites = 8,
}: ShadowOptions) {
  const total = pageCount(maxLevel);
  if (!Number.isSafeInteger(pageSize) || pageSize < 4) throw RangeError("Invalid shadow page size");
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > total)
    throw RangeError("Invalid shadow capacity");
  if (!Number.isSafeInteger(maxWrites) || maxWrites < 1)
    throw RangeError("Invalid shadow write budget");
  return { maxLevel, pageSize, capacity, maxWrites };
}

export class VirtualShadows implements ShadowMap {
  readonly wgsl: string;
  readonly #options: Required<ShadowOptions>;
  #gpu: Optional<ReturnType<typeof gpu>>;
  #feedback = new Feedback();
  #cache: Optional<ShadowCache>;
  #writes = 0;

  constructor(settings: ShadowOptions = {}) {
    this.#options = options(settings);
    this.wgsl = shader(this.#options.pageSize, this.#options.maxLevel);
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
    return {
      ...resources,
      resolution: this.#options.pageSize * 2 ** this.#options.maxLevel,
      record: (frame: ShadowFrame) => {
        feedback.begin();
        try {
          if (cache.update(frame)) feedback.reset(device, resources.table);
          const wanted = priorities(feedback.ids, this.#options.capacity - 1, frame);
          const writes = resources.table.update(wanted, this.#options.maxWrites);
          for (const page of writes) {
            resources.render(page, frame);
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

  stats() {
    const table = this.#gpu?.table;
    if (!table) throw Error("Virtual shadows detached");
    let fallback = 0;
    for (const id of this.#feedback.ids) if (!table.pool.table[id]) fallback++;
    return {
      ...table.stats(),
      writes: this.#writes,
      invalidated: this.#cache?.invalidated ?? 0,
      maxResidentLevel: this.#cache?.maxResidentLevel() ?? 0,
      fallback,
      feedback: this.#feedback.ids.length,
      feedbackErrors: this.#feedback.errors,
    };
  }
}
