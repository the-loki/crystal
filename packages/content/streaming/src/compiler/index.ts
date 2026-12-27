import type { MeshData } from "@crystal/renderer";
import { littleEndian, type MeshManifest, type MeshPage, validateMesh } from "../archive/format.ts";
import { type Cut, type Seams, seamsOf, simplify } from "./simplify.ts";
import { deviation } from "./surface.ts";
import { weld } from "./weld.ts";

export interface CompileOptions {
  leafTriangles?: number;
  /** Opt in to sharing vertices whose only difference is normal direction (0 to 5 degrees). */
  weldNormalDegrees?: number;
  /** Default displacement bounds collapse chains. Surface samples original vertices against each cut. */
  metric?: "displacement" | "surface";
}

type Bounds = { min: [number, number, number]; max: [number, number, number] };
type Node = Bounds & {
  error: number;
  data: Uint8Array<ArrayBuffer>;
  vertices: number;
  triangles: number;
  children: Node[];
};

function bounds(mesh: MeshData, faces: Uint32Array) {
  const box: Bounds = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };
  for (const id of faces)
    for (let k = 0; k < 3; k++) {
      const x = mesh.vertices[id * 12 + k] + 0;
      box.min[k] = Math.min(box.min[k], x);
      box.max[k] = Math.max(box.max[k], x);
    }
  return box;
}

function combine(a: Bounds, b: Bounds) {
  const box: Bounds = { min: [...a.min], max: [...a.max] };
  for (let k = 0; k < 3; k++) {
    box.min[k] = Math.min(box.min[k], b.min[k]);
    box.max[k] = Math.max(box.max[k], b.max[k]);
  }
  return box;
}

// Split whole triangles on their longest centroid axis. A median fallback bounds tree depth.
function partition(mesh: MeshData, order: Uint32Array, parts = 0) {
  const p = mesh.vertices,
    t = mesh.indices;
  const center = (i: number, k: number) =>
    p[t[i] * 12 + k] + p[t[i + 1] * 12 + k] + p[t[i + 2] * 12 + k];
  let axis = 0,
    mid = 0,
    longest = -1;
  for (let k = 0; k < 3; k++) {
    let lo = Infinity,
      hi = -Infinity;
    for (const id of order) {
      const x = center(id, k);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    if (hi - lo > longest) {
      longest = hi - lo;
      axis = k;
      mid = (lo + hi) * 0.5;
    }
  }
  if (parts) {
    // Allocate an integral number of nearly full leaves to each side.
    order.sort((a, b) => center(a, axis) - center(b, axis) || a - b);
    return Math.round((order.length * Math.floor(parts / 2)) / parts);
  }
  let split = 0;
  for (let i = 0; i < order.length; i++) {
    if (center(order[i], axis) >= mid) continue;
    const a = order[i];
    order[i] = order[split];
    order[split++] = a;
  }
  if (Math.min(split, order.length - split) < order.length * 0.3) {
    order.sort((a, b) => center(a, axis) - center(b, axis) || a - b);
    split = order.length >> 1;
  }
  return split;
}

function leaf(mesh: MeshData, order: Uint32Array): Cut {
  const faces = new Uint32Array(order.length * 3);
  let at = 0;
  for (const i of order) {
    faces[at++] = mesh.indices[i];
    faces[at++] = mesh.indices[i + 1];
    faces[at++] = mesh.indices[i + 2];
  }
  return { faces, radii: new Map(), error: 0 };
}

function encode(mesh: MeshData, cut: Cut, box: Bounds, children: Node[]): Node {
  const { faces, error } = cut;
  const { vertices, tangents, vertexAlpha } = mesh;
  const ids = new Map<number, number>();
  for (const id of faces) if (!ids.has(id)) ids.set(id, ids.size);
  const n = ids.size;
  const alpha = n * (tangents ? 16 : 12);
  const words = alpha + (vertexAlpha ? n : 0);
  const data = new Uint8Array(words * 4 + faces.byteLength);
  const out = new Float32Array(data.buffer, 0, words);
  const indices = new Uint32Array(data.buffer, words * 4);
  for (const [id, local] of ids) {
    for (let k = 0; k < 12; k++) out[12 * local + k] = vertices[12 * id + k];
    if (tangents) for (let k = 0; k < 4; k++) out[n * 12 + 4 * local + k] = tangents[4 * id + k];
    if (vertexAlpha) out[alpha + local] = vertexAlpha[id];
  }
  for (let i = 0; i < faces.length; i++) indices[i] = ids.get(faces[i]) ?? 0;
  return { ...box, error, data, vertices: n, triangles: faces.length / 3, children };
}

function build(
  mesh: MeshData,
  order: Uint32Array,
  target: number,
  seams?: Seams,
): { node: Node; cut: Cut } {
  if (order.length <= target) {
    const cut = leaf(mesh, order);
    return { node: encode(mesh, cut, bounds(mesh, cut.faces), []), cut };
  }
  const split = partition(mesh, order, seams ? Math.ceil(order.length / target) : 0);
  const a = build(mesh, order.subarray(0, split), target, seams);
  const b = build(mesh, order.subarray(split), target, seams);
  const box = combine(a.node, b.node);
  const [x, y, z] = box.max.map((value, i) => value - box.min[i]);
  const diagonal = Math.hypot(x, y, z);
  // Limit travel across long, narrow panels by the area of their bounding box.
  const span = seams ? Math.min(diagonal, Math.sqrt(2 * (x * y + y * z + z * x))) : diagonal;
  const coarse = seams ? Math.max(4, Math.round(0.8 * target)) : target;
  // A dense pinned outline can exceed the nominal count. Preserve detail in the interior.
  const cut = simplify(mesh, a.cut, b.cut, coarse, (1.65 * span) / Math.sqrt(target), seams);
  if (seams && cut.faces.length < a.cut.faces.length + b.cut.faces.length)
    cut.error = deviation(mesh, order, cut.faces, cut.error);
  const children = cut.error > 0 ? [a.node, b.node] : [];
  return { node: encode(mesh, cut, box, children), cut };
}

export function compileMesh(
  input: MeshData,
  { leafTriangles = 2048, metric = "displacement", weldNormalDegrees = 0 }: CompileOptions = {},
) {
  littleEndian();
  validateMesh(input);
  if (!Number.isFinite(weldNormalDegrees) || weldNormalDegrees < 0 || weldNormalDegrees > 5)
    throw RangeError("Expected 0 to 5 degrees for normal welding");
  if (!Number.isSafeInteger(leafTriangles) || leafTriangles < 4 || leafTriangles > 65536)
    throw RangeError("Expected 4 to 65536 triangles per partition");
  if (metric !== "displacement" && metric !== "surface")
    throw RangeError("Expected a displacement or surface metric");
  const mesh = weldNormalDegrees ? weld(input, weldNormalDegrees) : input;
  const order = new Uint32Array(mesh.indices.length / 3);
  for (let i = 0; i < order.length; i++) order[i] = i * 3;
  const seams =
    metric === "surface" && order.length > leafTriangles ? seamsOf(mesh.vertices) : undefined;
  const { node } = build(mesh, order, leafTriangles, seams);
  const pages: Uint8Array<ArrayBuffer>[] = [];
  const entries: MeshPage[] = [];
  let offset = 0;
  function append(current: Node): number {
    const { data, children, ...rest } = current;
    const id = pages.length;
    const ids: number[] = [];
    entries.push({ ...rest, id, offset, bytes: data.byteLength, children: ids });
    pages.push(data);
    offset += data.byteLength;
    for (const child of children) ids.push(append(child));
    return id;
  }
  append(node);
  const manifest: MeshManifest = {
    version: 1,
    tangents: !!mesh.tangents,
    vertexAlpha: !!mesh.vertexAlpha,
    pages: entries,
  };
  return { manifest, pages };
}
