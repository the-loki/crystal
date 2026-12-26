// Compose a single-axis local hinge with its parent, directly into the matrix
// already referenced by every material on this moving part.
export function joint(
  out: Float32Array,
  parent: Float32Array,
  axis: 0 | 1 | 2,
  angle: number,
  x = 0,
  y = 0,
  z = 0,
) {
  const a = ((axis + 1) % 3) * 4,
    b = ((axis + 2) % 3) * 4;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  out.set(parent);
  for (let i = 0; i < 3; i++) {
    out[a + i] = parent[a + i] * c + parent[b + i] * s;
    out[b + i] = parent[b + i] * c - parent[a + i] * s;
    out[12 + i] = parent[12 + i] + parent[i] * x + parent[i + 4] * y + parent[i + 8] * z;
  }
}
