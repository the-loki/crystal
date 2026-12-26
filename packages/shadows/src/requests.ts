import type { Optional } from "@crystal/core";
import { type PageTable, pageAt, pageId } from "@crystal/pages";
import type { ShadowFrame } from "@crystal/renderer";

function closest(ids: readonly number[], frame: ShadowFrame, limit: number) {
  const {
    light: m,
    camera: [x, y, z],
  } = frame;
  const u = 0.5 + 0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12]);
  const v = 0.5 - 0.5 * (m[1] * x + m[5] * y + m[9] * z + m[13]);
  const sorted = ids.map((id) => {
    const { x, y, level } = pageAt(id);
    const side = 2 ** level;
    const distance = ((x + 0.5) / side - u) ** 2 + ((y + 0.5) / side - v) ** 2;
    return { id, distance };
  });
  sorted.sort((a, b) => a.distance - b.distance || a.id - b.id);
  return sorted.slice(0, limit).map((item) => item.id);
}

export function priorities(leaves: readonly number[], slots: number, frame: ShadowFrame) {
  if (!slots || !leaves.length) return [];
  let cover = leaves;
  let detail: readonly number[] = [];
  while (cover.length > slots && pageAt(cover[0]).level > 1) {
    const parents = new Set<number>();
    for (const id of cover) {
      const { x, y, level } = pageAt(id);
      parents.add(pageId(level - 1, x >> 1, y >> 1));
    }
    detail = cover;
    cover = [...parents];
  }
  const chosen = closest(cover, frame, slots);
  if (chosen.length < slots) chosen.push(...closest(detail, frame, slots - chosen.length));
  return chosen;
}

export class Feedback {
  #next: Optional<{ read: () => Promise<number[]>; serial: number }>;
  #retained = false;
  #latest = Promise.resolve();
  #serial = 0;
  #applied = 0;
  ids: number[] = [];
  errors = 0;

  capture(table: PageTable, encoder: GPUCommandEncoder) {
    this.#retained = !table.canCapture;
    const read = table.capture(encoder);
    if (!this.#retained) this.#next = { read, serial: ++this.#serial };
  }

  collect() {
    if (!this.#next) return this.#latest;
    const { read, serial } = this.#next;
    this.#next = undefined;
    this.#latest = read().then(
      (ids) => {
        if (serial > this.#applied) {
          this.#applied = serial;
          this.ids = ids;
        }
      },
      (error) => {
        this.errors++;
        throw error;
      },
    );
    return this.#latest;
  }

  begin() {
    if (this.#next) this.collect().catch(() => {});
  }

  reset(device: GPUDevice, table: PageTable) {
    this.clear();
    if (!this.#retained) return;
    // A skipped copy leaves requests on the GPU. Clear them before the new projection draws.
    const encoder = device.createCommandEncoder({ label: "Reset shadow requests" });
    encoder.clearBuffer(table.feedback);
    device.queue.submit([encoder.finish()]);
    this.#retained = false;
  }

  destroy() {
    this.#next = undefined;
    this.clear();
  }

  clear() {
    // A discarded command buffer may never have cleared the GPU bits.
    // Keep the unread callback so its slot can still be returned after submission.
    this.#retained ||= Boolean(this.#next);
    this.#applied = this.#serial;
    this.ids = [];
  }
}
