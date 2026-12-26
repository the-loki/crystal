import type { MeshManifest } from "./format.ts";

export const MiB = 1024 ** 2;
export const limits = {
  index: 2 * MiB,
  directory: 8 * MiB,
  block: 16 * MiB,
  packed: 24 * MiB,
  parts: 4096,
} as const;

export function bounded(value: number, max: number) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max)
    throw RangeError("Invalid geometry block size");
  return value;
}

export function filename(sha256: string) {
  return `${sha256.replaceAll("+", "-").replaceAll("/", "_").slice(0, -1)}.cgb`;
}

export function layout(manifest: MeshManifest, ids: readonly number[]) {
  let vertices = 0,
    indices = 0;
  const stride = 12 + (manifest.tangents ? 4 : 0) + (manifest.vertexAlpha ? 1 : 0);
  for (const id of ids) {
    const page = manifest.pages[id];
    vertices += page.vertices;
    indices += page.triangles * 3;
  }
  const decoded = bounded((vertices * stride + indices) * 4, limits.block);
  return { vertices, indices, stride, decoded };
}

export interface Digest {
  readonly sha256: string;
  readonly bytes: number;
}

export interface Block extends Digest {
  readonly pages: readonly number[];
  readonly unpacked: number;
}

function word(data: Uint8Array, at: number, n: number) {
  return (
    (data[at] | (data[at + n] << 8) | (data[at + 2 * n] << 16) | (data[at + 3 * n] << 24)) >>> 0
  );
}

function dictionary(data: Uint8Array, count: number, stride: number) {
  const values = new Uint32Array(count * stride);
  for (let col = 0; col < stride; col++) {
    let previous = 0;
    const start = 4 + col * 4 * count;
    for (let i = 0; i < count; i++) {
      previous ^= word(data, start + i, count);
      values[i * stride + col] = previous;
    }
  }
  return values;
}

function copyVertex(
  out: Uint32Array,
  i: number,
  n: number,
  source: Uint32Array,
  at: number,
  stride: number,
) {
  for (let k = 0; k < 12; k++) out[i * 12 + k] = source[at + k];
  if (stride >= 16) for (let k = 0; k < 4; k++) out[12 * n + i * 4 + k] = source[at + 12 + k];
  if (stride % 2) out[(stride - 1) * n + i] = source[at + stride - 1];
}

// The dictionary stores exact vertex bits, including optional planar tangents and alpha.
// A zero reference introduces the next vertex. All other references must point backwards.
export function unpack(data: Uint8Array<ArrayBuffer>, block: Block, manifest: MeshManifest) {
  const { vertices, indices, stride, decoded } = layout(manifest, block.pages);
  const count = bounded(
    new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(0, true),
    vertices,
  );
  const refs = 4 + count * stride * 4,
    faces = refs + vertices * 4;
  if (faces + indices * 4 !== data.length) throw RangeError("Invalid packed geometry length");
  const values = dictionary(data, count, stride);
  const result = new Uint8Array(decoded);
  let seen = 0,
    offset = 0,
    v = 0,
    f = 0;
  for (const id of block.pages) {
    const { vertices: n, triangles, bytes } = manifest.pages[id];
    const out = new Uint32Array(result.buffer, offset, bytes / 4);
    for (let i = 0; i < n; i++) {
      const ref = word(data, refs + v++, vertices);
      if (ref > seen || (!ref && seen === count))
        throw RangeError("Invalid geometry dictionary reference");
      const index = ref ? ref - 1 : seen++;
      copyVertex(out, i, n, values, index * stride, stride);
    }
    let next = 0;
    for (let i = 0; i < triangles * 3; i++) {
      const code = word(data, faces + f++, indices);
      const index = next - code;
      if (index < 0 || index >= n) throw RangeError("Invalid geometry index");
      out[n * stride + i] = index;
      if (!code) next++;
    }
    if (next !== n) throw RangeError("Unused geometry vertex");
    offset += bytes;
  }
  if (seen !== count) throw RangeError("Unused geometry dictionary entry");
  return result;
}
