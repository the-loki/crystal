import type { MeshData, Vec3 } from "@crystal/renderer";

const reach = 82432;

function outer(n: number) {
  if (n === -reach) return -65536;
  if (n === 65536) return reach;
  return n + 2048;
}

export type HeightAt = (x: number, z: number) => number;

// The canyon is as narrow as 48 metres. Sample its western reach more closely
// than the flat basin, keeping just the endpoints of long dry or flat stretches.
function column(x: number, heightAt: HeightAt) {
  const points: number[] = [];
  const river = x >= -16384 && x <= 1280;
  const outlet = x >= -1024;
  const lake = x >= -1024 && x <= 10240;
  for (let z = -reach; z <= reach; ) {
    const depth = Math.max(-8, Math.min(72, -heightAt(x, z)));
    const n = points.length;
    if (
      n >= 4 &&
      depth === points[n - 1] &&
      depth === points[n - 3] &&
      (depth === -8 ? z - points[n - 4] <= 16384 : z - points[n - 4] <= 2048)
    )
      points[n - 2] = z;
    else points.push(z, depth);
    if (z < -16384 || z >= 16384) z = outer(z);
    else if (river && z >= 4096 && z < (outlet ? 6144 : 12288)) z += 8;
    else if (lake && z >= -2560 && z < 8192) z += 32;
    else z += 256;
  }
  return { x, points };
}

// Only switch diagonals for a depth difference of at least one metre.
// Signed depths are stored in the last vertex channel with an 80 m range.
function crossesShelf(vertices: Float32Array, first: number, second: number) {
  const a = first * 12 + 11,
    b = second * 12 + 11;
  // Restrict the switch to submerged shelves in the top two metres.
  if (
    vertices[a] < 0.1 ||
    vertices[a] > 0.125 ||
    vertices[b + 12] < 0.1 ||
    vertices[b + 12] > 0.125
  )
    return false;
  const current = Math.abs(vertices[a + 12] - vertices[b]);
  const alternate = Math.abs(vertices[b + 12] - vertices[a]);
  return current - alternate > 1 / 80;
}

// Adjacent columns share their entire edge even when sampled at different pitches.
function stitch(
  vertices: Float32Array,
  indices: Uint32Array,
  index: number,
  first: number,
  second: number,
  end: number,
) {
  const limit = second;
  while (first + 1 < limit || second + 1 < end) {
    const a = first + 1 < limit ? vertices[(first + 1) * 12 + 2] : Infinity;
    const b = second + 1 < end ? vertices[(second + 1) * 12 + 2] : Infinity;
    indices[index++] = first;
    const left = vertices[first * 12 + 2],
      right = vertices[second * 12 + 2];
    const across = a === b && left === right && crossesShelf(vertices, first, second);
    if (!across && a + left <= b + right) {
      indices[index++] = ++first;
      indices[index++] = second;
    } else {
      indices[index++] = second + 1;
      indices[index++] = second++;
    }
  }
  return index;
}

// Walk the neighbouring column once, including compacted flats and changes of pitch.
function sounding(points: readonly number[]) {
  let i = 0;
  return (z: number) => {
    while (points[i + 2] < z) i += 2;
    const fraction = (z - points[i]) / (points[i + 2] - points[i]);
    return points[i + 1] + fraction * (points[i + 3] - points[i + 1]);
  };
}

// Terrain decides coverage. UV carries the depth gradient towards deeper water.
export function bed(heightAt: HeightAt): MeshData {
  const columns = [];
  let count = 0,
    triangles = 0,
    last = 0;
  for (let x = -reach; x <= reach; ) {
    const row = column(x, heightAt);
    const n = row.points.length / 2;
    if (last) triangles += n + last - 2;
    count += n;
    last = n;
    columns.push(row);
    if (x < -16384 || x >= 16384) x = outer(x);
    else x += x < 1280 ? 8 : x < 10240 ? 32 : 256;
  }
  const vertices = new Float32Array(count * 12),
    indices = new Uint32Array(triangles * 3);
  let first = 0,
    index = 0,
    id = 0;
  for (let c = 0; c < columns.length; c++) {
    const { x, points } = columns[c];
    const west = columns[Math.max(0, c - 1)];
    const east = columns[Math.min(columns.length - 1, c + 1)];
    const left = sounding(west.points),
      right = sounding(east.points);
    const second = id;
    for (let i = 0; i < points.length; i += 2) {
      const z = points[i];
      const a = Math.max(0, i - 2),
        b = Math.min(points.length - 2, i + 2);
      const dx = (right(z) - left(z)) / (east.x - west.x);
      const dz = (points[b + 1] - points[a + 1]) / (points[b] - points[a]);
      vertices.set([x, 0, z, 0, 1, 0, dx, dz, 1, 1, 1, (points[i + 1] + 8) / 80], id++ * 12);
    }
    if (second) index = stitch(vertices, indices, index, first, second, id);
    first = second;
  }
  return { vertices, indices };
}

export class Wake {
  private time = -Infinity;
  private x = 0;
  private z = 0;
  private heading = 0;
  private speed = 0;

  advance([x, y, z]: Vec3, time: number, wet: boolean) {
    const dt = time - this.time;
    const dx = x - this.x,
      dz = z - this.z;
    const step = Math.hypot(dx, dz);
    if (dt < 0 || dt > 0.35 || step > Math.max(8, dt * 420)) this.speed = 0;
    else if (dt > 0) {
      const gain = 1 - Math.exp(-dt * 12);
      this.speed += (Math.min(1, step / (dt * 82)) - this.speed) * gain;
      if (step > 0.012) this.heading = 0.5 + Math.atan2(dz, dx) / (Math.PI * 2);
    }
    this.x = x;
    this.z = z;
    this.time = time;
    const height = Math.max(0, Math.min(1, (y - 2) / 24));
    return {
      heading: this.heading,
      strength: wet ? this.speed * (1 - height * height * (3 - 2 * height)) : 0,
    };
  }
}
