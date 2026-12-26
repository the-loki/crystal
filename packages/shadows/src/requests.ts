import type { Optional } from "@crystal/core";
import { type PageTable, pageAt, pageId } from "@crystal/pages";
import type { ShadowFrame } from "@crystal/renderer";

interface Candidate {
  id: number;
  parent: number;
  distance: number;
  priority: number;
}

type Focus = Pick<ShadowFrame, "light" | "camera">;

function candidates(ids: readonly number[], frame: Focus) {
  const {
    light: m,
    camera: [x, y, z],
  } = frame;
  const u = 0.5 + 0.5 * (m[0] * x + m[4] * y + m[8] * z + m[12]);
  const v = 0.5 - 0.5 * (m[1] * x + m[5] * y + m[9] * z + m[13]);
  const all = new Map<number, Candidate>();
  for (let id of ids) {
    while (id && !all.has(id)) {
      const { x, y, level } = pageAt(id);
      const side = 2 ** level;
      const parent = pageId(level - 1, x >> 1, y >> 1);
      const dx = x + 0.5 - u * side;
      const dy = y + 0.5 - v * side;
      const distance = (dx * dx + dy * dy) / (side * side);
      // Distance in page widths is monotonic along a branch, including the camera's cell.
      const priority = Math.max(Math.abs(dx), Math.abs(dy), 0.5);
      all.set(id, { id, parent, distance, priority });
      id = parent;
    }
  }
  return [...all.values()];
}

export function priorities(requests: readonly number[], slots: number, frame: Focus) {
  if (!slots || !requests.length) return [];
  const pages = candidates(requests, frame);
  const wanted = new Set(requests);
  if (wanted.size > slots) {
    // Collapse distant branches first. A fine receiver can keep its own page even
    // when adjacent receivers share an ancestor several levels coarser.
    pages.sort((a, b) => b.priority - a.priority || b.id - a.id);
    for (const { id, parent } of pages) {
      if (wanted.size <= slots) break;
      if (parent && wanted.delete(id)) wanted.add(parent);
    }
  }
  return pages
    .filter((page) => wanted.has(page.id))
    .sort((a, b) => a.distance - b.distance || a.id - b.id)
    .slice(0, slots)
    .map((page) => page.id);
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

  reset(device: GPUDevice, table: PageTable, translate: (id: number) => Optional<number>) {
    const next = this.ids.map(translate).filter((id) => id !== undefined);
    this.clear();
    this.ids = next;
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
