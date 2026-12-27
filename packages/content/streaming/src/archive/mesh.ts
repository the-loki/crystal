import type { Optional } from "@crystal/core";
import type { MeshData, Vec3 } from "@crystal/renderer";
import { validate } from "../geometry/select.ts";
import { GeometryStream, limits } from "../geometry/stream.ts";
import type { Cluster, MeshFactory, StreamOptions } from "../geometry/types.ts";
import {
  littleEndian,
  type MeshManifest,
  type MeshPage,
  type MeshRange,
  validateMesh,
} from "./format.ts";

export type MeshReader = (range: MeshRange, signal: AbortSignal) => Promise<Uint8Array>;

function integer(n: number) {
  return Number.isSafeInteger(n) && n > 0;
}
function bounds(v: Vec3): Vec3 {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite))
    throw RangeError("Invalid page bounds");
  return Object.freeze([v[0], v[1], v[2]] as const);
}

function record(page: MeshPage, id: number, offset: number, stride: number) {
  if (
    !page ||
    page.id !== id ||
    page.offset !== offset ||
    !integer(page.bytes) ||
    !integer(offset + page.bytes) ||
    !integer(page.vertices) ||
    !integer(page.triangles) ||
    page.bytes !== page.vertices * stride + page.triangles * 12
  )
    throw RangeError("Invalid mesh page layout");
  const { vertices, triangles, bytes, error } = page;
  const { children } = page;
  if (
    !Array.isArray(children) ||
    !(children.length === 0 ? error === 0 : children.length === 2 && error > 0)
  )
    throw RangeError("Invalid mesh page hierarchy");
  const min = bounds(page.min),
    max = bounds(page.max);
  return { id, offset, bytes, vertices, triangles, error, min, max, children: [...children] };
}

function nesting(page: MeshPage, parent: MeshPage) {
  if (
    page.error > parent.error ||
    page.min.some((v, i) => v < parent.min[i] || page.max[i] > parent.max[i])
  )
    throw RangeError("Page escapes its parent's error or bounds");
}

export function directory(manifest: MeshManifest) {
  const { pages, tangents, vertexAlpha } = manifest;
  if (
    manifest.version !== 1 ||
    typeof tangents !== "boolean" ||
    typeof vertexAlpha !== "boolean" ||
    !Array.isArray(pages) ||
    !pages.length
  )
    throw RangeError("Invalid mesh manifest");
  const stride = 48 + (tangents ? 16 : 0) + (vertexAlpha ? 4 : 0);
  const table: MeshPage[] = [];
  const nodes: Cluster[] = [];
  const parent = new Int32Array(pages.length).fill(-1);
  let offset = 0;
  for (let i = 0; i < pages.length; i++) {
    const entry = record(pages[i], i, offset, stride);
    const { bytes, error, min, max, children } = entry;
    if (i > 0 && parent[i] < 0) throw RangeError("Unreachable geometry page");
    if (i > 0) nesting(entry, table[parent[i]]);
    for (const child of children) {
      if (!Number.isInteger(child) || child <= i || child >= pages.length || parent[child] !== -1)
        throw RangeError("Invalid page reference");
      parent[child] = i;
    }
    const depth = i === 0 ? 0 : nodes[parent[i]].depth + 1;
    const page = {
      id: String(i),
      depth,
      bytes,
      error,
      min,
      max,
      children: () => children.map((c) => nodes[c]),
    };
    validate(page);
    table.push(entry);
    nodes.push(page);
    offset += bytes;
  }
  return { table, nodes, tangents, vertexAlpha };
}

export function decode(
  data: Uint8Array,
  page: MeshPage,
  tangents: boolean,
  vertexAlpha: boolean,
): MeshData {
  if (!(data instanceof Uint8Array) || data.byteOffset % 4 || data.byteLength !== page.bytes)
    throw RangeError("Invalid mesh page payload size or alignment");
  const n = page.vertices;
  let at = data.byteOffset;
  const floats = (size: number) => {
    const out = new Float32Array(data.buffer, at, n * size);
    at += out.byteLength;
    return out;
  };
  const vertices = floats(12);
  const mesh = {
    vertices,
    ...(tangents ? { tangents: floats(4) } : {}),
    ...(vertexAlpha ? { vertexAlpha: floats(1) } : {}),
    indices: new Uint32Array(data.buffer, at, page.triangles * 3),
  };
  validateMesh(mesh);
  for (let i = 0; i < vertices.length; i += 12)
    for (let k = 0; k < 3; k++) {
      const x = vertices[i + k];
      if (x < page.min[k] || x > page.max[k]) throw RangeError("Vertex exceeds mesh page bounds");
    }
  return mesh;
}

function archive(manifest: MeshManifest, read: MeshReader) {
  const { table, nodes, tangents, vertexAlpha } = directory(manifest);
  async function load(cluster: Cluster, signal: AbortSignal) {
    signal.throwIfAborted();
    const page = table[Number(cluster.id)];
    const { id, bytes, offset } = page;
    const data = await read({ id, bytes, offset }, signal);
    signal.throwIfAborted();
    return decode(data, page, tangents, vertexAlpha);
  }
  return { root: nodes[0], load };
}

export async function openMesh(
  renderer: MeshFactory,
  manifest: MeshManifest,
  read: MeshReader,
  options: StreamOptions & { signal?: AbortSignal } = {},
) {
  littleEndian();
  const signal = options.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  const { root, load } = archive(manifest, read);
  limits(root, options);
  const ticket = options.memory?.reserve("Geometry root read", { ram: root.bytes });
  let first: Optional<MeshData>;
  try {
    first = await load(root, signal);
    signal.throwIfAborted();
  } finally {
    ticket?.release();
  }
  // Hand the charge to synchronous installation and release the initial CPU view immediately.
  return new GeometryStream(
    renderer,
    {
      root,
      load,
      get initial() {
        if (!first) throw Error("Root already installed");
        const mesh = first;
        first = undefined;
        return mesh;
      },
    },
    options,
  );
}
