import type { Optional } from "@crystal/core";
import type { MeshData } from "@crystal/renderer";

type Faces = Uint32Array;
export interface Cut {
  faces: Faces;
  radii: Map<number, number>;
  error: number;
}

type Link = number[];
type Move = { from: number; to: number; cost: number; distance: number; ring: Link };

// Pairs around a vertex are oriented opposite edges of its incident triangles.
function links(faces: Faces) {
  const stars = new Map<number, Link>();
  function add(a: number, b: number, c: number) {
    const pairs = stars.get(a);
    if (pairs) pairs.push(b, c);
    else stars.set(a, [b, c]);
  }
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i],
      b = faces[i + 1],
      c = faces[i + 2];
    add(a, b, c);
    add(b, c, a);
    add(c, a, b);
  }
  return stars;
}

// Only a single closed fan is removable. This pins every border, seam and split.
function fan(vertex: number, pairs: Link) {
  if (pairs.length < 6 || pairs.length > 96 || pairs.includes(vertex)) return;
  const ring = [pairs[0]];
  let next = pairs[1];
  while (next !== ring[0]) {
    if (ring.includes(next)) return;
    ring.push(next);
    let successor = -1;
    for (let i = 0; i < pairs.length; i += 2) {
      if (pairs[i] !== next) continue;
      if (successor !== -1) return;
      successor = pairs[i + 1];
    }
    if (successor === -1) return;
    next = successor;
  }
  if (ring.length * 2 === pairs.length) return ring;
}

// Only the two triangles incident to the edge may disappear.
function topology(ring: Link, i: number, other: Link) {
  const a = ring[(i + 1) % ring.length],
    b = ring[(i + ring.length - 1) % ring.length];
  for (let j = 0; j < other.length; j += 2) {
    const x = other[j],
      y = other[j + 1];
    if ((x !== a && x !== b && ring.includes(x)) || (y !== a && y !== b && ring.includes(y)))
      return false;
    if (ring.length === 3 && ((x === a && y === b) || (x === b && y === a))) return false;
  }
  return true;
}

function uv(p: Float32Array, a: number, b: number, c: number) {
  return (
    (p[b + 6] - p[a + 6]) * (p[c + 7] - p[a + 7]) - (p[b + 7] - p[a + 7]) * (p[c + 6] - p[a + 6])
  );
}
function squared(x: number, y: number, z: number) {
  return x * x + y * y + z * z;
}
// Preserve winding and avoid creating slivers against a locked edge.
function penalty(p: Float32Array, from: number, to: number, a: number, b: number) {
  const x = p[a] - p[from],
    y = p[a + 1] - p[from + 1],
    z = p[a + 2] - p[from + 2];
  const u = p[b] - p[from],
    v = p[b + 1] - p[from + 1],
    w = p[b + 2] - p[from + 2];
  const nx = y * w - z * v,
    ny = z * u - x * w,
    nz = x * v - y * u;
  const area = nx * nx + ny * ny + nz * nz;
  if (!area) return Infinity;
  if (a === to || b === to) return 0;
  const winding = uv(p, from, a, b);
  if (winding && winding * uv(p, to, a, b) <= 0) return Infinity;
  const dx = p[to] - p[from],
    dy = p[to + 1] - p[from + 1],
    dz = p[to + 2] - p[from + 2];
  const mx = nx + dy * (z - w) - dz * (y - v);
  const my = ny + dz * (x - u) - dx * (z - w);
  const mz = nz + dx * (y - v) - dy * (x - u);
  const angle = nx * mx + ny * my + nz * mz;
  const after = squared(mx, my, mz);
  if (angle <= 0 || angle * angle < 0.04 * area * after) return Infinity;
  const edge = squared(x - u, y - v, z - w);
  const longest = Math.max(edge, squared(x - dx, y - dy, z - dz), squared(u - dx, v - dy, w - dz));
  if (after < 0.01 * longest * longest) {
    const before = Math.max(edge, squared(x, y, z), squared(u, v, w));
    if (after * before * before < area * longest * longest) return Infinity;
  }
  return (nx * dx + ny * dy + nz * dz) ** 2 / area;
}

function score(mesh: MeshData, from: number, to: number, ring: Link) {
  const p = mesh.vertices;
  const u = from * 12,
    v = to * 12;
  const length = (p[u] - p[v]) ** 2 + (p[u + 1] - p[v + 1]) ** 2 + (p[u + 2] - p[v + 2]) ** 2;
  if (!length) return;
  let planes = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i] * 12,
      b = ring[(i + 1) % ring.length] * 12;
    const term = penalty(p, u, v, a, b);
    if (term === Infinity) return;
    planes += term;
  }
  let detail = 0;
  for (let i = 3; i < 12; i++) detail += (p[u + i] - p[v + i]) ** 2;
  if (mesh.vertexAlpha) detail += (mesh.vertexAlpha[from] - mesh.vertexAlpha[to]) ** 2;
  if (mesh.tangents && mesh.tangents[from * 4 + 3] !== mesh.tangents[to * 4 + 3]) return;
  const cost = planes / ring.length + length * (0.003 + 0.025 * detail);
  return { from, to, cost, distance: Math.sqrt(length), ring };
}

function candidates(mesh: MeshData, { faces, radii }: Cut, limit: number) {
  const stars = links(faces);
  const moves: Move[] = [];
  for (const [from, pairs] of stars) {
    const ring = fan(from, pairs);
    // Avoid quadratic scans and serial collapses around a shared high-valence pole.
    if (!ring || ring.some((v) => (stars.get(v)?.length ?? 0) > 512)) continue;
    const radius = radii.get(from) ?? 0;
    if (radius >= limit) continue;
    let best: Optional<Move>;
    for (let i = 0; i < ring.length; i++) {
      const to = ring[i];
      const other = stars.get(to);
      if (!other || !topology(ring, i, other)) continue;
      const move = score(mesh, from, to, ring);
      if (!move || move.distance + radius > limit) continue;
      move.cost *= 1 + 2 * (radius / limit);
      if (!best || move.cost < best.cost) best = move;
    }
    if (best) moves.push(best);
  }
  return moves.sort((a, b) => a.cost - b.cost || a.from - b.from);
}

function round(mesh: MeshData, cut: Cut, target: number, limit: number) {
  const { faces, radii } = cut;
  const moves = candidates(mesh, cut, limit);
  const used = new Set<number>();
  const edits = new Map<number, number>();
  for (const { from, to, ring, distance } of moves) {
    if (used.has(from) || ring.some((v) => used.has(v))) continue;
    // Non-overlapping stars keep every tested triangle and edge valid throughout this round.
    used.add(from);
    for (const v of ring) used.add(v);
    edits.set(from, to);
    const bound = (radii.get(from) ?? 0) + distance;
    radii.set(to, Math.max(radii.get(to) ?? 0, bound));
    radii.delete(from);
    cut.error = Math.max(cut.error, bound);
    if (faces.length - 6 * edits.size <= target * 3) break;
  }
  if (!edits.size) return false;
  let count = 0;
  for (let i = 0; i < faces.length; i += 3) {
    const x = faces[i],
      y = faces[i + 1],
      z = faces[i + 2];
    const a = edits.get(x) ?? x,
      b = edits.get(y) ?? y,
      c = edits.get(z) ?? z;
    if ((a === b || b === c || c === a) && (a !== x || b !== y || c !== z)) continue;
    faces[count++] = a;
    faces[count++] = b;
    faces[count++] = c;
  }
  if (count !== faces.length - edits.size * 6) throw Error("Invalid manifold collapse");
  cut.faces = faces.subarray(0, count);
  return true;
}

export function simplify(mesh: MeshData, left: Cut, right: Cut, target: number, limit: number) {
  const faces = new Uint32Array(left.faces.length + right.faces.length);
  faces.set(left.faces);
  faces.set(right.faces, left.faces.length);
  const radii = left.radii;
  for (const [id, r] of right.radii) radii.set(id, Math.max(r, radii.get(id) ?? 0));
  const cut: Cut = { faces, radii, error: Math.max(left.error, right.error) };
  while (cut.faces.length > target * 3) {
    if (!round(mesh, cut, target, limit)) break;
  }
  return cut;
}
