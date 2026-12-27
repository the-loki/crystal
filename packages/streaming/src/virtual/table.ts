import type { MeshPage } from "../archive/format.ts";

export const groupTriangles = 128;
export const pageWords = 12;
export const counters = 16;
const none = 0xffffffff;

export function errorPixels(n: number) {
  if (!Number.isFinite(Math.fround(n)) || Math.fround(n) < 2 ** -126)
    throw RangeError("Expected a positive finite pixel error");
  return n;
}

export function drawBytes(groups: number, capacity: number, limit: number) {
  // Every slot holds four u32 words in the camera list and four more in the shadow list.
  const slots = groups * capacity;
  if (!Number.isSafeInteger(slots) || slots > Math.min(limit / 32, none / groupTriangles))
    throw RangeError(
      "Indirect draw capacity exceeded; split geometry instances into smaller batches",
    );
  return slots * 32;
}

export function buildDirectory(pages: readonly MeshPage[]) {
  const data = new Uint32Array(pages.length * pageWords);
  const floats = new Float32Array(data.buffer);
  data[7] = none;
  let leaves = 0;
  for (let i = pages.length - 1; i >= 0; i--) {
    const { min, max, error, triangles, vertices, children } = pages[i];
    const offset = i * pageWords;
    floats.set(min, offset);
    floats.set(max, offset + 4);
    floats[offset + 3] = error ? errorPixels(error) : 0;
    for (let j = 0; j < 7; j++)
      if (!Number.isFinite(floats[offset + j]))
        throw RangeError("Cluster bounds exceed the GPU float range");
    let refined = 0;
    for (const child of children) {
      data[child * pageWords + 7] = i;
      refined += data[child * pageWords + 11];
    }
    if (!children.length) leaves += triangles;
    const meshlets = Math.max(refined, Math.ceil(triangles / groupTriangles));
    if (meshlets > none || vertices > none || triangles > none)
      throw RangeError("Mesh exceeds the GPU index range");
    data[offset + 8] = children[0] ?? none;
    data[offset + 9] = vertices;
    data[offset + 10] = triangles;
    data[offset + 11] = meshlets;
  }
  return { data, meshlets: data[11], leaves };
}
