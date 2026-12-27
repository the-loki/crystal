import type { Memory, Reservation } from "@crystal/resources";

export type RecordData = Record<string, unknown>;
export type Source = ArrayBuffer | Uint8Array;
export const MiB = 1024 * 1024;
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(`GLB: ${message}`);
}

export function object(value: unknown, label: string): RecordData {
  check(
    value !== null && typeof value === "object" && !Array.isArray(value),
    `${label} must be an object`,
  );
  return value as RecordData;
}
export function list(value: unknown, label: string): unknown[] {
  if (value === undefined) return [];
  check(Array.isArray(value) && value.length <= 65536, `${label} must be a bounded array`);
  return value;
}
export function uint(value: unknown, label: string, max = 0xffffffff) {
  check(
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max,
    `invalid ${label}`,
  );
  return value;
}
export function index(value: unknown, items: readonly unknown[], label: string) {
  return uint(value, `${label} index`, items.length - 1);
}
export function numbers(value: unknown, size: number, label: string) {
  const arr = list(value, label);
  check(
    arr.length === size &&
      arr.every((v) => typeof v === "number" && Number.isFinite(Math.fround(v))),
    `invalid ${label}`,
  );
  return arr as number[];
}
export function optional<T>(value: unknown, fallback: T) {
  return value === undefined ? fallback : value;
}

export class Storage {
  readonly memory: Memory;
  #held: Reservation[] = [];
  #used = 0;
  constructor(memory: Memory) {
    this.memory = memory;
  }
  allocate(label: string, n: number) {
    check(n > 0 && this.#used + n <= 192 * MiB, "decoded payload limit exceeded");
    this.#held.push(this.memory.reserve(`GLB ${label}`, { ram: n }));
    this.#used += n;
  }
  release() {
    for (const lease of this.#held) lease.release();
    this.#held = [];
  }
}

function parts(bytes: Uint8Array) {
  check(bytes.length >= 28 && bytes.length <= 128 * MiB, "invalid file size");
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const word = (offset: number) => data.getUint32(offset, true);
  check(word(0) === 0x46546c67 && word(4) === 2 && word(8) === bytes.length, "invalid header");
  check(word(16) === 0x4e4f534a, "expected JSON chunk");
  const jsonSize = word(12);
  const offset = 20 + jsonSize;
  check(
    jsonSize > 0 && jsonSize <= 4 * MiB && !(jsonSize % 4) && offset + 8 <= bytes.length,
    "invalid JSON chunk",
  );
  check(word(offset + 4) === 0x004e4942, "expected BIN chunk");
  const length = word(offset);
  check(length % 4 === 0 && offset + 8 + length <= bytes.length, "invalid BIN chunk");
  let end = offset + 8 + length;
  while (end < bytes.length) {
    check(end + 8 <= bytes.length, "truncated chunk");
    const type = word(end + 4);
    check(type !== 0x004e4942 && type !== 0x4e4f534a, "duplicate GLB chunk");
    end += 8 + word(end);
    check(end % 4 === 0 && end <= bytes.length, "invalid trailing chunk");
  }
  return { json: bytes.subarray(20, offset), bin: bytes.subarray(offset + 8, offset + 8 + length) };
}

export function readDocument(input: Source, memory: Memory) {
  check(input instanceof Uint8Array || input instanceof ArrayBuffer, "expected byte buffer");
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  check(bytes.buffer instanceof ArrayBuffer, "shared input not supported");
  const { json, bin } = parts(bytes);
  const staging = memory.reserve("GLB JSON", { ram: json.length * 4 });
  try {
    const root = object(
      JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(json)),
      "document",
    );
    const asset = object(root.asset, "asset");
    check(
      asset.version === "2.0" && optional(asset.minVersion, "2.0") === "2.0",
      "unsupported asset version",
    );
    const required = list(root.extensionsRequired, "extensionsRequired");
    for (const ext of required)
      check(
        ext === "KHR_materials_emissive_strength" || ext === "KHR_materials_clearcoat",
        `unsupported required extension ${typeof ext === "string" ? ext.slice(0, 128) : ""}`,
      );
    const buffers = list(root.buffers, "buffers");
    check(buffers.length === 1, "expected one embedded buffer");
    const buffer = object(buffers[0], "buffer");
    check(buffer.uri === undefined, "buffer URI not supported");
    const length = uint(buffer.byteLength, "buffer length", bin.length);
    check(
      length > 0 && bin.length - length <= 3 && bin.subarray(length).every((v) => v === 0),
      "invalid BIN length or padding",
    );
    for (const image of list(root.images, "images"))
      check(object(image, "image").uri === undefined, "image URI not supported");
    return { root, bin: bin.subarray(0, length), staging };
  } catch (error) {
    staging.release();
    throw error;
  }
}
export type Document = ReturnType<typeof readDocument>;

export function entry(items: unknown, ref: unknown, label: string) {
  const values = list(items, label);
  return object(values[index(ref, values, label)], label);
}

export function bufferView({ root, bin }: Document, ref: unknown) {
  const v = entry(root.bufferViews, ref, "bufferView");
  check(v.buffer === 0, "invalid buffer reference");
  const start = uint(optional(v.byteOffset, 0), "bufferView offset");
  const length = uint(v.byteLength, "bufferView length");
  check(length > 0 && start + length <= bin.length, "bufferView exceeds BIN");
  return { v, start, length, bytes: bin.subarray(start, start + length) };
}
