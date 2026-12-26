import type { MeshData, Vec3 } from "@crystal/renderer";

export interface MeshRange {
  readonly id: number;
  readonly offset: number;
  readonly bytes: number;
}
export interface MeshPage extends MeshRange {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly error: number;
  readonly children: readonly number[];
  readonly vertices: number;
  readonly triangles: number;
}
export interface MeshManifest {
  readonly version: 1;
  readonly tangents: boolean;
  readonly vertexAlpha: boolean;
  readonly pages: readonly MeshPage[];
}
export function littleEndian() {
  if (new Uint8Array(new Uint32Array([1]).buffer)[0] !== 1)
    throw Error("Mesh archives require little-endian typed arrays");
}

export function payload(data: MeshData) {
  return (
    data.vertices.byteLength +
    data.indices.byteLength +
    (data.tangents?.byteLength ?? 0) +
    (data.vertexAlpha?.byteLength ?? 0)
  );
}

export function validateMesh({ vertices, indices, tangents, vertexAlpha }: MeshData) {
  const count = vertices.length / 12;
  if (
    !(vertices instanceof Float32Array) ||
    !vertices.length ||
    !Number.isInteger(count) ||
    !vertices.every(Number.isFinite)
  )
    throw RangeError("Expected twelve finite floats per static vertex");
  if (
    !(indices instanceof Uint32Array) ||
    !indices.length ||
    indices.length % 3 ||
    indices.some((i) => i >= count)
  )
    throw RangeError("Invalid static triangle indices");
  if (
    tangents &&
    (!(tangents instanceof Float32Array) ||
      tangents.length !== count * 4 ||
      tangents.some((n, i) => !Number.isFinite(n) || (i % 4 === 3 && Math.abs(n) !== 1)))
  )
    throw RangeError("Invalid tangent stream");
  if (
    vertexAlpha &&
    (!(vertexAlpha instanceof Float32Array) ||
      vertexAlpha.length !== count ||
      vertexAlpha.some((n) => !(n >= 0 && n <= 1)))
  )
    throw RangeError("Invalid vertex alpha");
}
