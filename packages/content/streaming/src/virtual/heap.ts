type Range = { offset: number; bytes: number };

// Addresses are stable while the GPU can draw the page. Keep free ranges in address order.
export class ClusterHeap {
  private readonly free: Range[] = [];
  used = 0;
  constructor(bytes: number) {
    this.free.push({ offset: 0, bytes });
  }

  take(bytes: number) {
    let best = -1;
    for (let i = 0; i < this.free.length; i++) {
      const available = this.free[i].bytes;
      if (available >= bytes && (best < 0 || available < this.free[best].bytes)) best = i;
      if (available === bytes) break;
    }
    if (best < 0) return -1;
    const range = this.free[best];
    const offset = range.offset;
    range.offset += bytes;
    range.bytes -= bytes;
    if (!range.bytes) this.free.splice(best, 1);
    this.used += bytes;
    return offset;
  }

  release(offset: number, bytes: number) {
    this.used -= bytes;
    let i = 0;
    while (i < this.free.length && this.free[i].offset < offset) i++;
    const before = this.free[i - 1],
      after = this.free[i];
    if (after && offset + bytes === after.offset) {
      bytes += after.bytes;
      this.free.splice(i, 1);
    }
    if (before && before.offset + before.bytes === offset) before.bytes += bytes;
    else this.free.splice(i, 0, { offset, bytes });
  }
}
