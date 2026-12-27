import type { MeshData } from "@crystal/renderer";

function aligned(v: Float32Array, a: number, b: number, cosine: number) {
  const ax = v[a + 3],
    ay = v[a + 4],
    az = v[a + 5];
  const bx = v[b + 3],
    by = v[b + 4],
    bz = v[b + 5];
  const dot = ax * bx + ay * by + az * bz;
  const length = Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz);
  return length > 0 && dot >= cosine * length;
}

// Match the first original normal, never a chain of small steps across a sharp edge.
// Compact all streams before identifying coincident edges, so retired copies do not pin a fan.
export function weld(mesh: MeshData, degrees: number): MeshData {
  const cosine = Math.cos((degrees * Math.PI) / 180);
  const representatives = new Map<string, number>();
  const order: number[] = [];
  const { vertices: v, tangents: t, vertexAlpha: alpha } = mesh;
  const ids = new Uint32Array(v.length / 12);
  for (let i = 0; i < ids.length; i++) {
    const a = i * 12;
    const key = [
      v[a],
      v[a + 1],
      v[a + 2],
      ...v.subarray(a + 6, a + 12),
      ...(t ? t.subarray(i * 4, i * 4 + 4) : []),
      alpha?.[i],
    ].join();
    const first = representatives.get(key);
    if (first !== undefined && aligned(v, a, first * 12, cosine)) {
      ids[i] = ids[first];
      continue;
    }
    if (first === undefined) representatives.set(key, i);
    ids[i] = order.length;
    order.push(i);
  }
  if (order.length === ids.length) return mesh;
  function compact(src: Float32Array, stride: number) {
    const out = new Float32Array(order.length * stride);
    for (let i = 0; i < order.length; i++) {
      const start = order[i] * stride;
      out.set(src.subarray(start, start + stride), i * stride);
    }
    return out;
  }
  return {
    vertices: compact(v, 12),
    indices: mesh.indices.map((i) => ids[i]),
    ...(t && { tangents: compact(t, 4) }),
    ...(alpha && { vertexAlpha: compact(alpha, 1) }),
  };
}
