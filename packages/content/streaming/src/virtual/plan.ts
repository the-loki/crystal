import type { MeshPage } from "../archive/format.ts";

// A request id names the parent, never one half of a sibling pair.
export class ClusterPlan {
  readonly priorities: Uint32Array;
  readonly wanted: Uint8Array;
  private readonly parent: Int32Array;
  private readonly order: Uint32Array;
  private readonly pages: readonly MeshPage[];
  ids: Uint32Array;
  limited = 0;
  constructor(pages: readonly MeshPage[]) {
    this.pages = pages;
    this.priorities = new Uint32Array(pages.length);
    this.wanted = new Uint8Array(pages.length);
    this.parent = new Int32Array(pages.length);
    this.order = new Uint32Array(pages.length);
    this.ids = this.order.subarray(0, 0);
    for (const page of pages) for (const child of page.children) this.parent[child] = page.id;
  }
  same(input: Uint32Array) {
    for (let i = 0; i < input.length; i++) if (input[i] !== this.priorities[i]) return false;
    return true;
  }

  size(id: number) {
    const [left, right] = this.pages[id].children;
    return this.pages[left].bytes + this.pages[right].bytes;
  }

  update(
    input: Uint32Array,
    bytes: number,
    held: (id: number) => boolean,
    failed: ReadonlyMap<number, string>,
  ) {
    const { pages, priorities, wanted, order, parent } = this;
    priorities.set(input);
    let n = 0;
    let missing = false;
    for (let i = 0; i < pages.length; i++) {
      // Stale feedback from a child must never outlive its parent.
      if (i) priorities[i] = Math.min(priorities[i], priorities[parent[i]]);
      if (priorities[i] && pages[i].children.length && !failed.has(i)) {
        order[n++] = i;
        if (!held(i)) missing = true;
      }
    }
    // Keep a close incumbent. Parent priority >= child priority, with smaller ids breaking ties.
    const score = (id: number) => priorities[id] * (held(id) ? 9 : 8);
    const ranked = order.subarray(0, n);
    if (missing) ranked.sort((a, b) => score(b) - score(a) || a - b);
    wanted.fill(0);
    let count = 0;
    this.limited = 0;
    for (const id of ranked) {
      if (id !== 0 && !wanted[parent[id]]) continue;
      const size = this.size(id);
      if (size > bytes) {
        this.limited++;
        continue;
      }
      bytes -= size;
      wanted[id] = 1;
      order[count++] = id;
    }
    this.ids = order.subarray(0, count);
    // Error determines admission. Read winners in the archive's parent order so
    // successive sibling pairs can share a single decoded block.
    if (missing) this.ids.sort();
  }
}
