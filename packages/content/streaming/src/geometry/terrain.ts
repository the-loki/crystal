import type { MeshData, Vec3 } from "@crystal/renderer";
import type { Cluster, GeometrySource, Terrain } from "./types.ts";

function gridLayout(n: number, skirts: boolean) {
  const row = n + 1;
  const border: number[] = [];
  if (skirts) {
    for (let i = 0; i < n; i++) border.push(i);
    for (let i = 0; i < n; i++) border.push(n + i * row);
    for (let i = 0; i < n; i++) border.push(row * row - 1 - i);
    for (let i = 0; i < n; i++) border.push((n - i) * row);
  }
  const count = (n * n + border.length) * 6;
  function indices() {
    const data = new Uint32Array(count);
    let at = 0;
    for (let z = 0; z < n; z++) {
      for (let x = 0; x < n; x++) {
        const i = z * row + x;
        data.set([i, i + row, i + 1, i + 1, i + row, i + row + 1], at);
        at += 6;
      }
    }
    for (let i = 0; i < border.length; i++) {
      const j = (i + 1) % border.length;
      const bottom = row * row;
      data.set([border[i], border[j], bottom + i, bottom + i, border[j], bottom + j], at);
      at += 6;
    }
    return data;
  }
  return {
    indices,
    border,
    vertices: row * row + border.length,
    indexBytes: count * Uint32Array.BYTES_PER_ELEMENT,
  };
}

function grid(options: Terrain) {
  const { center, size, height, segments = 16, maxDepth = 4, skirt = size / 64 } = options;
  const { indices, border, vertices, indexBytes } = gridLayout(segments, skirt > 0);
  const delta = size / (segments * 2 ** maxDepth);
  const bytes = vertices * 48 + indexBytes;
  function vertex(x: number, z: number) {
    const y = height(x, z);
    const dx = height(x - delta, z) - height(x + delta, z);
    const dz = height(x, z - delta) - height(x, z + delta);
    const length = Math.hypot(dx, 2 * delta, dz);
    const normal: Vec3 = [dx / length, (2 * delta) / length, dz / length];
    const color = options.color?.(x, y, z, normal) ?? [1, 1, 1];
    const u = (x - center[0]) / size + 0.5;
    const v = (z - center[1]) / size + 0.5;
    return [x, y, z, ...normal, u, v, ...color, 1];
  }
  function generate({ min, max }: Cluster): MeshData {
    const data = new Float32Array(vertices * 12);
    const step = (max[0] - min[0]) / segments;
    for (let z = 0; z <= segments; z++) {
      for (let x = 0; x <= segments; x++) {
        data.set(vertex(min[0] + x * step, min[2] + z * step), (z * (segments + 1) + x) * 12);
      }
    }
    for (const [i, source] of border.entries()) {
      const offset = (vertices - border.length + i) * 12;
      data.copyWithin(offset, source * 12, source * 12 + 12);
      data[offset + 1] -= skirt;
    }
    return { vertices: data, indices: indices() };
  }
  return { generate, bytes };
}

function validate(options: Terrain) {
  const { size, segments = 16, maxDepth = 4, skirt = size / 64, rootError = size / 32 } = options;
  if (!Number.isInteger(segments) || segments < 1 || segments > 256)
    throw RangeError("Invalid terrain segments");
  if (!Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 24)
    throw RangeError("Invalid terrain depth");
  if (
    ![...options.center, size, skirt, rootError].every(Number.isFinite) ||
    size <= 0 ||
    skirt < 0 ||
    rootError < 0
  )
    throw RangeError("Invalid terrain dimensions");
}

export function terrainPages(options: Terrain): GeometrySource {
  validate(options);
  const { center, size, height, maxDepth = 4, rootError = size / 32 } = options;
  const { generate, bytes } = grid(options);
  function tile(depth: number, i: number, j: number): Cluster {
    const step = size / 2 ** depth;
    const x = center[0] - size / 2 + i * step;
    const z = center[1] - size / 2 + j * step;
    const error = rootError / 2 ** depth;
    const samples = [
      height(x, z),
      height(x + step, z),
      height(x, z + step),
      height(x + step, z + step),
      height(x + step / 2, z + step / 2),
    ];
    return {
      id: `${depth}/${i}/${j}`,
      depth,
      bytes,
      error,
      min: [x, Math.min(...samples) - error, z],
      max: [x + step, Math.max(...samples) + error, z + step],
      children() {
        if (depth === maxDepth) return [];
        return [0, 1, 2, 3].map((k) => tile(depth + 1, i * 2 + (k % 2), j * 2 + Math.floor(k / 2)));
      },
    };
  }
  const root = tile(0, 0, 0);
  return {
    root,
    get initial() {
      return generate(root);
    },
    async load(page, signal) {
      await Promise.resolve();
      signal.throwIfAborted();
      return generate(page);
    },
  };
}

export function terrainSource(options: Terrain): GeometrySource {
  const { root, initial, load } = terrainPages(options);
  return { root, initial, load };
}
