import type { Lease, Memory } from "@crystal/resources";

type Data = Uint8Array<ArrayBuffer>;
interface Entry {
  acquire(): Lease<Data>;
  evict(): boolean;
}

/** The local size bound and the shared memory budget can independently evict idle entries. */
export class BlockCache {
  readonly entries = new Map<string, Entry>();
  readonly limit: number;
  readonly memory: Memory;
  readonly label: string;
  bytes = 0;
  evictions = 0;
  hits = 0;

  constructor(memory: Memory, label: string, limit: number) {
    if (!Number.isSafeInteger(limit) || limit < 0) throw RangeError("Invalid geometry cache size");
    this.memory = memory;
    this.label = label;
    this.limit = limit;
  }

  get(key: string) {
    const entry = this.entries.get(key);
    if (!entry) return;
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.hits++;
    return entry.acquire();
  }

  trim(target = 0) {
    for (const entry of this.entries.values()) {
      if (this.bytes <= target) break;
      entry.evict();
    }
  }

  put(key: string, data: Data) {
    const ram = data.byteLength;
    if (ram > this.limit || this.entries.has(key)) return;
    this.trim(this.limit - ram);
    if (this.bytes + ram > this.limit) return;
    const entry = this.memory.asset({
      label: this.label,
      ram,
      create: () => data,
      dispose: () => {
        this.entries.delete(key);
        this.bytes -= ram;
        this.evictions++;
      },
    });
    const held = entry.acquire();
    this.entries.set(key, entry);
    this.bytes += ram;
    held.release();
  }
}
