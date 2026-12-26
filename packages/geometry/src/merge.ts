import { checkColor, stride, white } from "./builder.ts";
import { transform } from "./matrix.ts";
import type { Color, MeshData, MeshPart, Vec3 } from "./types.ts";
import { finite } from "./validate.ts";
import { cross, dot } from "./vector.ts";

const identity = transform();

function normalBasis(m: Float32Array) {
  finite(m, 16, "model matrix");
  if (m[3] || m[7] || m[11] || m[15] !== 1) throw new RangeError("Expected affine model matrix");
  const x: Vec3 = [m[0], m[1], m[2]],
    y: Vec3 = [m[4], m[5], m[6]],
    z: Vec3 = [m[8], m[9], m[10]];
  const i = cross(y, z);
  const sign = Math.sign(dot(x, i));
  if (!sign) throw new RangeError("Singular model matrix");
  // Normalization removes the magnitude of the inverse determinant, but not its sign.
  return { i, j: cross(z, x), k: cross(x, y), sign };
}

function writeVertex(
  out: Float32Array,
  offset: number,
  source: Float32Array,
  start: number,
  m: Float32Array,
  basis: ReturnType<typeof normalBasis>,
  color: Color,
) {
  const x = source[start],
    y = source[start + 1],
    z = source[start + 2];
  const a = source[start + 3],
    b = source[start + 4],
    c = source[start + 5];
  const { i, j, k, sign } = basis;
  const nx = i[0] * a + j[0] * b + k[0] * c;
  const ny = i[1] * a + j[1] * b + k[1] * c;
  const nz = i[2] * a + j[2] * b + k[2] * c;
  const length = Math.hypot(nx, ny, nz);
  if (!length) throw new RangeError("Invalid source normal");
  const scale = sign / length;
  out[offset] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[offset + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[offset + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  out[offset + 3] = nx * scale;
  out[offset + 4] = ny * scale;
  out[offset + 5] = nz * scale;
  out[offset + 6] = source[start + 6];
  out[offset + 7] = source[start + 7];
  out[offset + 8] = source[start + 8] * color[0];
  out[offset + 9] = source[start + 9] * color[1];
  out[offset + 10] = source[start + 10] * color[2];
  out[offset + 11] = source[start + 11] * (color[3] ?? 1);
}

function append(out: MeshData, part: MeshPart, base: number, first: number) {
  const {
    mesh: { vertices, indices },
    model = identity,
    color = white,
  } = part;
  checkColor(color);
  const basis = normalBasis(model);
  for (let i = 0; i < vertices.length; i += stride) {
    writeVertex(out.vertices, base * stride + i, vertices, i, model, basis, color);
  }
  const count = vertices.length / stride;
  const flipped = basis.sign < 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    if (Math.max(a, b, c) >= count) throw new RangeError("Vertex index out of bounds");
    out.indices[first + i] = base + a;
    out.indices[first + i + 1] = base + (flipped ? c : b);
    out.indices[first + i + 2] = base + (flipped ? b : c);
  }
}

export function merge(parts: readonly MeshPart[]): MeshData {
  let floats = 0,
    indices = 0;
  for (const { mesh } of parts) {
    if (mesh.vertices.length % stride || mesh.indices.length % 3)
      throw new RangeError("Invalid triangle mesh");
    floats += mesh.vertices.length;
    indices += mesh.indices.length;
  }
  const out = { vertices: new Float32Array(floats), indices: new Uint32Array(indices) };
  let base = 0,
    first = 0;
  for (const part of parts) {
    append(out, part, base, first);
    base += part.mesh.vertices.length / stride;
    first += part.mesh.indices.length;
  }
  return out;
}

export function bake(mesh: MeshData, model: Float32Array, color: Color = white) {
  return merge([{ mesh, model, color }]);
}
