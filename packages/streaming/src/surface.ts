import type { MeshData } from "@crystal/renderer";

interface Box {
  lo: number[];
  hi: number[];
  triangles: Uint32Array;
  left?: Box;
  right?: Box;
}

// Split triangle centroids on the longest axis of the reduced page.
function index(p: Float32Array, f: Uint32Array, triangles: Uint32Array, depth = 0): Box {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  const node: Box = { lo, hi, triangles };
  for (const t of triangles) {
    for (let j = t; j < t + 3; j++) {
      const v = f[j] * 12;
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], p[v + k]);
        hi[k] = Math.max(hi[k], p[v + k]);
      }
    }
  }
  if (triangles.length <= 8 || depth >= 24) return node;
  let k = 0,
    mid = 0;
  for (let axis = 1; axis < 3; axis++) if (hi[axis] - lo[axis] > hi[k] - lo[k]) k = axis;
  const split = 1.5 * (lo[k] + hi[k]);
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    if (p[f[t] * 12 + k] + p[f[t + 1] * 12 + k] + p[f[t + 2] * 12 + k] >= split) continue;
    triangles[i] = triangles[mid];
    triangles[mid++] = t;
  }
  if (mid === 0 || mid === triangles.length) return node;
  node.left = index(p, f, triangles.subarray(0, mid), depth + 1);
  node.right = index(p, f, triangles.subarray(mid), depth + 1);
  return node;
}

function segment(x: number, y: number, z: number, u: number, v: number, w: number) {
  const d = u * u + v * v + w * w;
  const t = d ? Math.max(0, Math.min(1, (x * u + y * v + z * w) / d)) : 0;
  return (x - t * u) ** 2 + (y - t * v) ** 2 + (z - t * w) ** 2;
}

// Squared distance to the projected point inside the face, or to its nearest edge.
function triangle(p: Float32Array, i: number, a: number, b: number, c: number) {
  const x = p[i] - p[a],
    y = p[i + 1] - p[a + 1],
    z = p[i + 2] - p[a + 2];
  const u = p[b] - p[a],
    v = p[b + 1] - p[a + 1],
    w = p[b + 2] - p[a + 2];
  const r = p[c] - p[a],
    s = p[c + 1] - p[a + 1],
    t = p[c + 2] - p[a + 2];
  const aa = u * u + v * v + w * w,
    bb = r * r + s * s + t * t,
    ab = u * r + v * s + w * t;
  const pa = x * u + y * v + z * w,
    pb = x * r + y * s + z * t;
  const nx = v * t - w * s,
    ny = w * r - u * t,
    nz = u * s - v * r;
  const det = nx * nx + ny * ny + nz * nz,
    alpha = pa * bb - pb * ab,
    beta = pb * aa - pa * ab;
  if (det > 0 && alpha >= 0 && beta >= 0 && alpha + beta <= det) {
    return (nx * x + ny * y + nz * z) ** 2 / det;
  }
  return Math.min(
    segment(x, y, z, u, v, w),
    segment(x, y, z, r, s, t),
    segment(x - u, y - v, z - w, r - u, s - v, t - w),
  );
}

function lower(p: Float32Array, i: number, { lo, hi }: Box) {
  let d = 0;
  for (let k = 0; k < 3; k++) d += Math.max(lo[k] - p[i + k], p[i + k] - hi[k], 0) ** 2;
  return d;
}

function nearest(
  p: Float32Array,
  i: number,
  f: Uint32Array,
  node: Box,
  threshold: number,
  best = Infinity,
): number {
  const { left, right } = node;
  if (!left || !right) {
    for (const t of node.triangles) {
      best = Math.min(best, triangle(p, i, f[t] * 12, f[t + 1] * 12, f[t + 2] * 12));
      if (best <= threshold) break;
    }
    return best;
  }
  const a = lower(p, i, left),
    b = lower(p, i, right);
  if (Math.min(a, b) < best) best = nearest(p, i, f, a < b ? left : right, threshold, best);
  if (best > threshold && Math.max(a, b) < best)
    best = nearest(p, i, f, a < b ? right : left, threshold, best);
  return best;
}

// Compare every removed original vertex with the actual page.
// Values below the inherited bound need no refinement.
export function deviation(
  { vertices, indices }: MeshData,
  order: Uint32Array,
  faces: Uint32Array,
  inherited: number,
) {
  const retained = new Set(faces);
  const tree = index(
    vertices,
    faces,
    Uint32Array.from({ length: faces.length / 3 }, (_, i) => 3 * i),
  );
  let worst = inherited * inherited;
  for (const offset of order)
    for (let j = offset; j < offset + 3; j++) {
      const i = indices[j];
      if (retained.has(i)) continue;
      retained.add(i);
      worst = Math.max(worst, nearest(vertices, i * 12, faces, tree, worst));
    }
  return Math.sqrt(worst);
}
