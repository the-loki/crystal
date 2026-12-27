import type { MeshShape, Shape } from "../types.ts";

function checkArray(a: Float32Array | Uint32Array, n: number, label: string) {
  if (
    !a.length ||
    a.length % 3 ||
    a.length > n * 3 ||
    !(a.buffer instanceof ArrayBuffer) ||
    a.byteLength !== a.buffer.byteLength
  )
    throw RangeError(`Invalid mesh ${label} array`);
}

type Geometry = { vertices: Float32Array; indices: Uint32Array };

export function triangleMesh(...pieces: readonly Geometry[]): MeshShape {
  let size = 0;
  for (const { vertices, indices } of pieces) {
    if (!(vertices instanceof Float32Array) || !vertices.length || vertices.length % 12)
      throw RangeError("Expected 12 floats per collision vertex");
    if (!(indices instanceof Uint32Array) || !indices.length || indices.length % 3)
      throw RangeError("Expected a triangle index array");
    size += indices.length;
  }
  if (!size || size > 131072 * 3) throw RangeError("Triangle limit exceeded");
  const positions: number[] = [],
    indices = new Uint32Array(size),
    unique = new Map<string, number>();
  let at = 0;
  for (const { vertices, indices: refs } of pieces)
    for (const ref of refs) {
      const offset = ref * 12;
      if (offset >= vertices.length) throw RangeError("Mesh triangle index out of range");
      const x = vertices[offset],
        y = vertices[offset + 1],
        z = vertices[offset + 2],
        key = `${x}/${y}/${z}`;
      let index = unique.get(key);
      if (index === undefined) {
        index = unique.size;
        if (index >= 65536) throw RangeError("Welded vertex limit exceeded");
        unique.set(key, index);
        positions.push(x, y, z);
      }
      indices[at++] = index;
    }
  const shape = { type: "mesh", positions: new Float32Array(positions), indices } as const;
  validateMesh(shape);
  return shape;
}

export function meshBytes(items: readonly { shape: Shape }[]) {
  let bytes = 0;
  for (const { shape } of items)
    if (shape.type === "mesh") {
      bytes += shape.positions.byteLength + shape.indices.byteLength;
      if (bytes > 4 * 1024 * 1024) throw RangeError("Static meshes exceed 4 MiB per batch");
    }
  return bytes;
}

export function validateMesh({ positions: p, indices }: MeshShape) {
  if (!(p instanceof Float32Array) || !(indices instanceof Uint32Array))
    throw TypeError("Expected packed mesh arrays");
  checkArray(p, 65536, "vertex");
  checkArray(indices, 131072, "triangle");
  for (const x of p)
    if (!Number.isFinite(x) || Math.abs(x) > 1e6) throw RangeError("Invalid mesh coordinate");
  for (let t = 0; t < indices.length; t += 3) {
    const i = indices[t] * 3,
      j = indices[t + 1] * 3,
      k = indices[t + 2] * 3;
    if (Math.max(i, j, k) >= p.length) throw RangeError("Mesh triangle index out of range");
    const ax = p[j] - p[i],
      ay = p[j + 1] - p[i + 1],
      az = p[j + 2] - p[i + 2];
    const bx = p[k] - p[i],
      by = p[k + 1] - p[i + 1],
      bz = p[k + 2] - p[i + 2];
    if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 1e-10)
      throw RangeError("Degenerate mesh triangle");
  }
}
