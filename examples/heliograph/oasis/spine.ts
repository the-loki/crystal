import type { Vec3 } from "@crystal/geometry";
import { cross, delta, unit } from "../wake/sheet.ts";
import type { articulate } from "./pose.ts";

type Skeleton = ReturnType<typeof articulate>;
const sides = 8;
const rows = 21;
const points = sides * rows;
const ring = Array.from({ length: sides }, (_, i) => {
  const a = (i * Math.PI * 2) / sides;
  return [Math.cos(a), -Math.sin(a)] as const;
});

export function spine(count: number) {
  const vertices = new Float32Array(points * count * 12),
    indices = new Uint32Array(count * sides * (rows - 1) * 6);
  let n = 0;
  for (let j = 0; j < count; j++)
    for (let row = 0; row < rows - 1; row++)
      for (let i = 0; i < sides; i++) {
        const p = j * points + row * sides;
        const a = p + i,
          b = p + ((i + 1) % sides);
        indices.set([a, b, a + sides, b, b + sides, a + sides], n);
        n += 6;
      }
  return { vertices, indices };
}

function center(pose: Skeleton, row: number, origin: Vec3): Vec3 {
  const i = Math.floor(row * 0.5);
  const node = (k: number) => pose.neck[Math.max(0, k)] ?? pose.head;
  const a = node(i - 1),
    b = node(i),
    c = node(i + 1),
    d = node(i + 2);
  function at(k: number) {
    const p = 12 + k;
    if (row % 2 === 0) return b[p] - origin[k];
    return (-a[p] + 9 * (b[p] + c[p]) - d[p]) / 16 - origin[k];
  }
  return [at(0), at(1), at(2)];
}

export function neckStride(pose: Skeleton, v: Float32Array, index: number, origin: Vec3) {
  const m = pose.body;
  const lateral: Vec3 = [m[0], m[1], m[2]];
  const scale = Math.hypot(...lateral);
  let offset = index * points * 12;
  if (offset + points * 12 > v.length) throw RangeError("Overlapping close bird colonies");
  let current = center(pose, 0, origin);
  let prev = current;
  for (let row = 0; row < rows; row++) {
    const next = row === rows - 1 ? current : center(pose, row + 1, origin);
    const tangent = unit(delta(next, prev));
    const back = unit(cross(lateral, tangent));
    const side = cross(tangent, back);
    const t = row / (rows - 1);
    const r = scale * (0.0219 + 0.041 * (1 - t) ** 5 + 0.012 * t ** 9);
    for (let i = 0; i < sides; i++) {
      const [x, y] = ring[i];
      for (let axis = 0; axis < 3; axis++) {
        const normal = x * side[axis] + y * back[axis];
        v[offset + axis] = current[axis] + normal * r;
        v[offset + 3 + axis] = normal;
      }
      v[offset + 6] = i / sides;
      v[offset + 7] = t;
      v[offset + 8] = 0.883;
      v[offset + 9] = 0.326 + 0.141 * (1 - t);
      v[offset + 10] = 0.281 + 0.156 * (1 - t);
      v[offset + 11] = 1;
      offset += 12;
    }
    prev = current;
    current = next;
  }
}
