import type { Optional } from "@crystal/core";
import { type PageTable, type PageWrite, pageAt, pageId } from "@crystal/pages";
import type { Batch, ShadowFrame, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { Casters } from "./history.ts";
import { guard } from "./shader.ts";

// Project the local box using the linear rows of light * model.
function interval(
  light: Float32Array,
  axis: number,
  box: readonly number[],
  model: Float32Array,
  offset: number,
) {
  const a = light[axis],
    b = light[axis + 4],
    c = light[axis + 8];
  const project = (i: number) =>
    a * model[offset + i] + b * model[offset + i + 1] + c * model[offset + i + 2];
  const x = project(0),
    y = project(4),
    z = project(8);
  const center = x * box[0] + y * box[1] + z * box[2] + project(12) + light[axis + 12];
  const r = Math.abs(x) * box[4] + Math.abs(y) * box[5] + Math.abs(z) * box[6];
  return [center - r, center + r];
}

interface Tile {
  id: number;
  x: number;
  y: number;
  side: number;
}

interface Coverage {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function coverage(batch: Batch, frame: ShadowFrame) {
  const bounds = frame.bounds(batch.mesh);
  const result = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const { model } of batch.instances) {
    const [x0, x1] = interval(frame.light, 0, bounds, model, 0);
    const [y0, y1] = interval(frame.light, 1, bounds, model, 0);
    result.x0 = Math.min(result.x0, x0);
    result.x1 = Math.max(result.x1, x1);
    result.y0 = Math.min(result.y0, y0);
    result.y1 = Math.max(result.y1, y1);
  }
  return result;
}

function tile(id: number): Tile {
  const { x, y, level } = pageAt(id);
  return { id, x, y, side: 2 ** level };
}

function overlaps({ x, y, side }: Tile, { x0, y0, x1, y1 }: Coverage, pad: number) {
  return (
    (x0 + 1) * 0.5 * side <= x + 1 + pad &&
    (x1 + 1) * 0.5 * side >= x - pad &&
    (1 - y1) * 0.5 * side <= y + 1 + pad &&
    (1 - y0) * 0.5 * side >= y - pad
  );
}

function shift(dx: number, dy: number) {
  return (id: number): Optional<number> => {
    const { level, x, y } = pageAt(id);
    const side = 2 ** level;
    const u = x + dx * side;
    const v = y + dy * side;
    if (!Number.isInteger(u) || !Number.isInteger(v) || u < 0 || u >= side || v < 0 || v >= side)
      return;
    return pageId(level, u, v);
  };
}

export class ShadowCache {
  readonly #active = new Map<number, Tile>();
  readonly #light = new Float32Array(16);
  readonly #table: PageTable;
  readonly #padding: number;
  readonly #casters: Casters;
  #dirty = true;
  #coverage = new WeakMap<Batch, Coverage>();
  draws = 0;
  culled = 0;
  invalidated = 0;
  remapped = 0;

  constructor(table: PageTable, pageSize: number, memory?: Memory) {
    this.#table = table;
    this.#padding = guard / pageSize;
    this.#casters = new Casters(memory);
  }

  invalidate() {
    this.#dirty = true;
  }

  update(frame: ShadowFrame) {
    const before = this.#active.size;
    this.remapped = 0;
    this.draws = 0;
    this.culled = 0;
    const translate = this.#reproject(frame.light);
    if (translate) this.#coverage = new WeakMap();
    this.#casters.update(
      frame,
      (bounds, model, offset) => this.#changed(bounds, model, offset),
      (batch) => this.#coverage.delete(batch),
    );
    this.invalidated = before - this.#active.size;
    return translate;
  }

  #reproject(light: Float32Array) {
    const dx = (light[12] - this.#light[12]) * 0.5;
    const dy = (this.#light[13] - light[13]) * 0.5;
    const reset = this.#dirty || light.some((v, i) => i !== 12 && i !== 13 && v !== this.#light[i]);
    if (!reset && !dx && !dy) return;
    this.#light.set(light);
    this.#dirty = false;
    if (reset) {
      this.#active.clear();
      this.#table.invalidate();
      return () => undefined;
    }
    const translate = shift(dx, dy);
    this.#table.pool.remap(translate);
    for (const [slot, tile] of this.#active) {
      const id = translate(tile.id);
      if (id === undefined) this.#active.delete(slot);
      else this.mark({ id, slot });
    }
    this.remapped = this.#active.size;
    return translate;
  }

  #changed(bounds: readonly number[], model: Float32Array, offset: number) {
    if (!this.#active.size) return;
    const [z0, z1] = interval(this.#light, 2, bounds, model, offset);
    if (z1 < 0 || z0 > 1) return;
    const [x0, x1] = interval(this.#light, 0, bounds, model, offset);
    const [y0, y1] = interval(this.#light, 1, bounds, model, offset);
    if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return;
    const area = { x0, x1, y0, y1 };
    for (const [slot, page] of this.#active) {
      if (!overlaps(page, area, this.#padding)) continue;
      this.#table.invalidate(page.id);
      this.#active.delete(slot);
    }
  }

  include(id: number, frame: ShadowFrame) {
    const page = tile(id);
    return (batch: Batch) => {
      // The root already uses GPU light-frustum culling. Measure only dirty subpages.
      if (id) {
        let area = this.#coverage.get(batch);
        if (!area) {
          area = coverage(batch, frame);
          this.#coverage.set(batch, area);
        }
        if (!overlaps(page, area, this.#padding)) {
          this.culled++;
          return false;
        }
      }
      this.draws++;
      return true;
    };
  }

  mark({ id, slot }: PageWrite) {
    this.#active.set(slot, tile(id));
  }

  stats() {
    const { pool } = this.#table;
    const levels = new Array<number>(pool.maxLevel + 1).fill(0);
    for (const cell of this.#active.values()) levels[Math.log2(cell.side)]++;
    return {
      levels,
      maxResidentLevel: Math.max(
        0,
        levels.findLastIndex((count) => count > 0),
      ),
      ram: pool.table.byteLength + this.#casters.bytes(),
      draws: this.draws,
      culled: this.culled,
      remapped: this.remapped,
      invalidated: this.invalidated,
    };
  }

  probe(position: Vec3, pageSize: number) {
    if (this.#dirty || !this.#active.size) throw Error("Shadow projection unavailable");
    if (position.length !== 3 || !position.every(Number.isFinite))
      throw RangeError("Invalid shadow probe");
    const [x, y, z] = position;
    const m = this.#light;
    const project = (i: number) => x * m[i] + y * m[i + 4] + z * m[i + 8] + m[i + 12];
    const u = 0.5 + 0.5 * project(0);
    const v = 0.5 - 0.5 * project(1);
    const depth = project(2);
    if (u <= 0 || u >= 1 || v <= 0 || v >= 1 || depth <= 0 || depth >= 1)
      return { inside: false } as const;
    const { pool } = this.#table;
    const side = 2 ** pool.maxLevel;
    const leaf = pageId(pool.maxLevel, Math.floor(u * side), Math.floor(v * side));
    const page = pool.lookup(leaf);
    const { level } = pageAt(page.id);
    const texelSize = 2 / (Math.hypot(m[0], m[4], m[8]) * pageSize * 2 ** level);
    return { inside: true, ...page, level, texelSize } as const;
  }

  destroy() {
    this.#casters.destroy();
    this.#active.clear();
  }
}
