import { type PageTable, type PageWrite, pageAt } from "@crystal/pages";
import type { ShadowFrame } from "@crystal/renderer";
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

export class ShadowCache {
  readonly #active = new Map<number, Tile>();
  readonly #light = new Float32Array(16);
  readonly #table: PageTable;
  readonly #padding: number;
  readonly #casters: Casters;
  #dirty = true;
  invalidated = 0;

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
    const reset = this.#dirty || frame.light.some((value, i) => value !== this.#light[i]);
    if (reset) {
      this.#active.clear();
      this.#table.invalidate();
      this.#light.set(frame.light);
      this.#dirty = false;
    }
    this.#casters.update(frame, (bounds, model, offset) => this.#changed(bounds, model, offset));
    this.invalidated = before - this.#active.size;
    return reset;
  }

  #changed(bounds: readonly number[], model: Float32Array, offset: number) {
    if (!this.#active.size) return;
    const [z0, z1] = interval(this.#light, 2, bounds, model, offset);
    if (z1 < 0 || z0 > 1) return;
    const [x0, x1] = interval(this.#light, 0, bounds, model, offset);
    const [y0, y1] = interval(this.#light, 1, bounds, model, offset);
    if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) return;
    const pad = this.#padding;
    for (const [slot, { id, side, x, y }] of this.#active) {
      if (
        (x0 + 1) * 0.5 * side > x + 1 + pad ||
        (x1 + 1) * 0.5 * side < x - pad ||
        (1 - y1) * 0.5 * side > y + 1 + pad ||
        (1 - y0) * 0.5 * side < y - pad
      )
        continue;
      this.#table.invalidate(id);
      this.#active.delete(slot);
    }
  }

  mark({ id, slot }: PageWrite) {
    const { x, y, level } = pageAt(id);
    this.#active.set(slot, { id, x, y, side: 2 ** level });
  }

  maxResidentLevel() {
    let side = 1;
    for (const tile of this.#active.values()) side = Math.max(side, tile.side);
    return Math.log2(side);
  }

  destroy() {
    this.#casters.destroy();
    this.#active.clear();
  }
}
