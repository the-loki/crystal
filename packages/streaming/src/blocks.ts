import type { Optional } from "@crystal/core";
import { Memory, type Reservation } from "@crystal/resources";
import type { MeshReader } from "./archive.ts";
import { BlockCache } from "./block-cache.ts";
import { bounded, type Digest, filename, limits, MiB, unpack } from "./block-codec.ts";
import { type Chunk, type Location, parseDirectory } from "./block-directory.ts";
import { download, expandedSize, inflate, validateDigest } from "./block-io.ts";
import { littleEndian, type MeshManifest } from "./format.ts";

export interface BlockSource extends Digest {
  readonly url: URL;
}
export interface BlockOptions {
  memory?: Memory;
  signal?: AbortSignal;
  maxLoads?: number;
  cacheBytes?: number;
  compressedBytes?: number;
}
export interface BlockPart {
  readonly manifest: MeshManifest;
  readonly read: MeshReader;
}

interface Client {
  accept: (bytes: Uint8Array<ArrayBuffer>) => void;
  reject: (reason: unknown) => void;
}
interface Job {
  chunk: Chunk;
  controller: AbortController;
  clients: Set<Client>;
}

async function directory(source: BlockSource, memory: Memory, signal: AbortSignal) {
  const ticket = memory.reserve("Geometry index gzip", { ram: source.bytes });
  let staging: Optional<Reservation>;
  try {
    const data = await download(source.url, source, signal);
    const size = expandedSize(data, limits.directory);
    // Byte stream, text and transient JSON metadata. JS object overhead is estimated.
    staging = memory.reserve("Geometry index decode", { ram: 5 * size });
    const parts = parseDirectory(await inflate(data, size, signal));
    const ram = parts.reduce((n, p) => n + 512 + p.locations.length * 768, 0);
    return { parts, ram, ticket: memory.reserve("Geometry block table", { ram }) };
  } finally {
    staging?.release();
    ticket.release();
  }
}

class Store {
  readonly cache: BlockCache;
  readonly compressed: BlockCache;
  readonly pending = new Map<string, Job>();
  readonly queue = new Set<Job>();
  readonly active = new Set<Promise<void>>();
  readonly memory: Memory;
  readonly url: URL;
  readonly maxLoads: number;
  closed = false;
  metrics = { loads: 0, joined: 0, errors: 0, downloaded: 0 };

  constructor(
    source: BlockSource,
    {
      memory = new Memory(),
      cacheBytes = 4 * MiB,
      compressedBytes = 0,
      maxLoads = 3,
    }: BlockOptions,
  ) {
    this.cache = new BlockCache(memory, "Geometry block", cacheBytes);
    this.compressed = new BlockCache(memory, "Geometry block gzip", compressedBytes);
    this.maxLoads = bounded(maxLoads, 16);
    this.memory = memory;
    this.url = source.url;
    this.metrics.downloaded = source.bytes;
  }

  trim() {
    this.cache.trim();
    this.compressed.trim();
  }

  async load({ chunk, controller, clients }: Job) {
    const { signal } = controller;
    const { sha256, bytes, unpacked, decoded, manifest } = chunk;
    // During decode the intermediate bytes coexist with the vertex dictionary and output.
    const hit = this.compressed.get(sha256);
    const ram = (hit ? 0 : bytes) + 2 * unpacked + decoded;
    let scratch: Optional<Reservation>;
    try {
      scratch = this.memory.reserve("Geometry block decode", { ram });
      if (!hit) this.metrics.loads++;
      const response =
        hit?.value ?? (await download(new URL(filename(sha256), this.url), chunk, signal));
      if (!hit) this.metrics.downloaded += bytes;
      if (expandedSize(response, limits.packed) !== unpacked)
        throw RangeError("Invalid geometry block length");
      const packed = await inflate(response, unpacked, signal);
      signal.throwIfAborted();
      const data = unpack(packed, chunk, manifest);
      // Transfer the verified arrays into reclaimable storage before notifying clients.
      scratch.release();
      if (!hit) this.compressed.put(sha256, response);
      this.cache.put(sha256, data);
      for (const client of clients) client.accept(data);
    } finally {
      scratch?.release();
      hit?.release();
      if (this.closed) this.trim();
    }
  }

  async run(job: Job) {
    try {
      await this.load(job);
    } catch (error) {
      if (!job.controller.signal.aborted) this.metrics.errors++;
      for (const client of job.clients) client.reject(error);
    } finally {
      job.clients.clear();
      if (this.pending.get(job.chunk.sha256) === job) this.pending.delete(job.chunk.sha256);
    }
  }

  pump() {
    for (const job of this.queue) {
      if (this.closed || this.active.size >= this.maxLoads) break;
      this.queue.delete(job);
      const task = this.run(job).finally(() => {
        this.active.delete(task);
        this.pump();
      });
      this.active.add(task);
    }
  }

  cancel(job: Job, reason: unknown) {
    this.pending.delete(job.chunk.sha256);
    this.queue.delete(job);
    job.controller.abort(reason);
    for (const client of job.clients) client.reject(reason);
    job.clients.clear();
  }

  wait(job: Job, start: number, end: number, signal: AbortSignal) {
    return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
      const client = {
        accept: (bytes: Uint8Array<ArrayBuffer>) => {
          signal.removeEventListener("abort", abort);
          resolve(bytes.slice(start, end));
        },
        reject: (reason: unknown) => {
          signal.removeEventListener("abort", abort);
          reject(reason);
        },
      };
      const abort = () => {
        job.clients.delete(client);
        client.reject(signal.reason);
        if (!job.clients.size) this.cancel(job, signal.reason);
      };
      signal.addEventListener("abort", abort, { once: true });
      job.clients.add(client);
      this.pump();
    });
  }

  reader(locations: Location[]): MeshReader {
    return async ({ id, offset, bytes }, signal) => {
      signal.throwIfAborted();
      if (this.closed) throw Error("Geometry block store is closed");
      const page = Number.isSafeInteger(id) && locations[id]?.chunk.manifest.pages[id];
      if (!page || page.id !== id || page.offset !== offset || page.bytes !== bytes)
        throw RangeError("Invalid geometry page request");
      const { chunk, start } = locations[id];
      const key = chunk.sha256;
      const hit = this.cache.get(key);
      if (hit) {
        try {
          return hit.value.slice(start, start + bytes);
        } finally {
          hit.release();
        }
      }
      let job = this.pending.get(key);
      if (!job) {
        if (this.queue.size >= 256) throw RangeError("Geometry block queue is full");
        job = { chunk, controller: new AbortController(), clients: new Set() };
        this.pending.set(key, job);
        this.queue.add(job);
      } else this.metrics.joined++;
      return this.wait(job, start, start + bytes, signal);
    };
  }
}

/** Open only the integrity-checked directory. Page reads return private copies for the caller's staging budget. */
export async function openBlocks(entry: BlockSource, options: BlockOptions = {}) {
  littleEndian();
  const source = verifiedSource(entry, limits.index);
  const signal = options.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  const store = new Store(source, options);
  const table = await directory(source, store.memory, signal);
  let parts: readonly BlockPart[] = Object.freeze(
    table.parts.map(({ manifest, locations }) =>
      Object.freeze({ manifest, read: store.reader(locations) }),
    ),
  );
  const destroy = () => {
    if (store.closed) return;
    store.closed = true;
    signal.removeEventListener("abort", destroy);
    const reason = signal.reason ?? new DOMException("Geometry store destroyed", "AbortError");
    for (const job of store.pending.values()) store.cancel(job, reason);
    store.trim();
    for (const part of table.parts) part.locations.length = 0;
    table.parts.length = 0;
    parts = Object.freeze([]);
    table.ticket.release();
  };
  signal.addEventListener("abort", destroy, { once: true });
  if (signal.aborted) {
    destroy();
    signal.throwIfAborted();
  }
  return {
    get parts() {
      return parts;
    },
    stats: () => ({
      ...store.metrics,
      active: store.active.size,
      queued: store.queue.size,
      hits: store.cache.hits,
      cached: store.cache.entries.size,
      cachedBytes: store.cache.bytes,
      evictions: store.cache.evictions,
      compressedBytes: store.compressed.bytes,
      compressedHits: store.compressed.hits,
      compressedEvictions: store.compressed.evictions,
      directoryBytes: store.closed ? 0 : table.ram,
      closed: store.closed,
    }),
    idle: async () => {
      while (store.active.size) await Promise.all(store.active);
    },
    trim: () => store.trim(),
    destroy,
  };
}

function verifiedSource(entry: BlockSource, limit: number) {
  const { bytes, sha256 } = entry;
  const url = new URL(entry.url.href);
  if (
    !/^https?:$/.test(url.protocol) ||
    url.username ||
    url.password ||
    url.hash ||
    (globalThis.location && url.origin !== globalThis.location.origin)
  )
    throw RangeError("Expected a same-origin asset URL without credentials");
  const source = { bytes, sha256, url };
  validateDigest(source, limit);
  return source;
}

export interface PackedBytes extends BlockSource {
  readonly unpacked: number;
}

type Consume<T> = (data: Uint8Array<ArrayBuffer>) => T | Promise<T>;

interface PackedStore {
  cache: BlockCache;
  generation: number;
  closed: boolean;
}
async function packed<T>(
  entry: PackedBytes,
  memory: Memory,
  consume: Consume<T>,
  signal: AbortSignal,
  store?: PackedStore,
): Promise<T> {
  if (store?.closed) throw Error("Packed cache is closed");
  const source = verifiedSource(entry, 32 * MiB);
  const size = bounded(entry.unpacked, 64 * MiB);
  signal.throwIfAborted();
  const key = `${source.sha256}:${source.bytes}:${size}`;
  const held = store?.cache.get(key);
  const generation = store?.generation;
  try {
    const ticket = memory.reserve("Compressed asset staging", {
      ram: size + (held ? 0 : source.bytes),
    });
    let reusable: Optional<Uint8Array<ArrayBuffer>>;
    try {
      const bytes = held?.value ?? (await download(source.url, source, signal));
      if (expandedSize(bytes, size) !== size) throw RangeError("Unexpected asset size");
      const decoded = await inflate(bytes, size, signal);
      signal.throwIfAborted();
      const result = await consume(decoded);
      if (!held && !signal.aborted) reusable = bytes;
      return result;
    } finally {
      ticket.release();
      if (reusable && store && generation === store.generation) store.cache.put(key, reusable);
    }
  } finally {
    held?.release();
    if (held && store && generation !== store.generation) store.cache.entries.get(key)?.evict();
  }
}

/** Reserve staging through the callback. Copy or transform data before retaining it. */
export function withPackedBytes<T>(
  entry: PackedBytes,
  memory: Memory,
  consume: Consume<T>,
  signal: AbortSignal = new AbortController().signal,
): Promise<T> {
  return packed(entry, memory, consume, signal);
}

/** Reuse verified compressed data between transfers without retaining the consumer's output. */
export function createPackedCache(memory: Memory, limit: number) {
  const cache = new BlockCache(memory, "Cached compressed asset", limit);
  const store: PackedStore = { cache, generation: 0, closed: false };
  function trim() {
    store.generation++;
    cache.trim();
  }
  function read<T>(
    entry: PackedBytes,
    consume: Consume<T>,
    signal: AbortSignal = new AbortController().signal,
  ) {
    return packed(entry, memory, consume, signal, store);
  }
  return {
    read,
    trim,
    stats: () => ({
      bytes: cache.bytes,
      hits: cache.hits,
      evictions: cache.evictions,
      entries: cache.entries.size,
      closed: store.closed,
    }),
    destroy() {
      store.closed = true;
      trim();
    },
  };
}
