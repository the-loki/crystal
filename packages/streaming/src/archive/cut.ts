import type { Memory } from "@crystal/resources";
import type { MeshFactory } from "../geometry/types.ts";
import { littleEndian, type MeshManifest } from "./format.ts";
import { decode, directory, type MeshReader } from "./mesh.ts";

export interface CutOptions {
  /** Stop at this depth, or use all leaves when omitted. */
  depth?: number;
  memory?: Memory;
  signal?: AbortSignal;
}

/** Load a fixed level of detail from the same validated archive as a virtual mesh. */
export async function openMeshCut(
  renderer: MeshFactory,
  manifest: MeshManifest,
  read: MeshReader,
  options: CutOptions = {},
) {
  const { depth, memory } = options;
  const signal = options.signal ?? new AbortController().signal;
  signal.throwIfAborted();
  littleEndian();
  if (depth !== undefined && (!Number.isSafeInteger(depth) || depth < 0))
    throw RangeError("Invalid mesh depth");
  const { table, nodes, tangents, vertexAlpha } = directory(manifest);
  const limit = depth ?? Infinity;
  const pages = table.filter(
    ({ id, children }) =>
      nodes[id].depth === limit || (!children.length && nodes[id].depth < limit),
  );
  let count = 0,
    triangles = 0,
    bytes = 0,
    peak = 0;
  for (const p of pages) {
    count += p.vertices;
    triangles += p.triangles;
    bytes += p.bytes;
    peak = Math.max(p.bytes, peak);
  }
  if (count > 0xffffffff || triangles > 0xffffffff / 3)
    throw RangeError("Mesh cut exceeds index space");
  const scratch = memory?.reserve("Fixed geometry cut", { ram: bytes + peak });
  try {
    const points = new Float32Array(count * 12);
    const indices = new Uint32Array(triangles * 3);
    const tangent = tangents ? new Float32Array(count * 4) : undefined;
    const alpha = vertexAlpha ? new Float32Array(count) : undefined;
    let offset = 0,
      index = 0;
    for (const page of pages) {
      const { id, offset: at, bytes } = page;
      const payload = await read({ id, offset: at, bytes }, signal);
      signal.throwIfAborted();
      const data = decode(payload, page, tangents, vertexAlpha);
      points.set(data.vertices, offset * 12);
      if (data.tangents) tangent?.set(data.tangents, offset * 4);
      if (data.vertexAlpha) alpha?.set(data.vertexAlpha, offset);
      for (const i of data.indices) indices[index++] = i + offset;
      offset += page.vertices;
    }
    const mesh = renderer.createMesh({
      vertices: points,
      indices,
      ...(tangent && { tangents: tangent }),
      ...(alpha && { vertexAlpha: alpha }),
    });
    return { mesh, triangles };
  } finally {
    scratch?.release();
  }
}
