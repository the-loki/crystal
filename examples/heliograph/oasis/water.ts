import type { MeshData } from "@crystal/renderer";
import { cover } from "./fringe.ts";
import { lakes, step, type Wetland } from "./placement.ts";
import { springTint } from "./springs.ts";

// Coordinates are positive integral metres inside this corner of the basin.
const stride = 16384;
const across = step,
  down = step * stride;
const corners = [0, across, down, down + across];
const dye = [
  [0.009, 0.148, 0.117],
  [0.219, 0.093, 0.036],
  [0.012, 0.117, 0.161],
  [0.312, 0.081, 0.083],
  [0.384, 0.132, 0.047],
  [0.078, 0.138, 0.059],
] as const;

type Writer = (vertices: Float32Array, offset: number, key: number) => void;
function grid(tiles: Set<number>, depthOffset: 7 | 11, write: Writer): MeshData {
  const ids = new Map<number, number>();
  for (const key of tiles)
    for (const off of corners) if (!ids.has(key + off)) ids.set(key + off, ids.size);
  const vertices = new Float32Array(ids.size * 12);
  const indices = new Uint32Array(tiles.size * 6);
  for (const [key, id] of ids) write(vertices, id * 12, key);
  function vertex(key: number) {
    const id = ids.get(key);
    if (id === undefined) throw Error("Disconnected wetland vertex");
    return id;
  }
  let cursor = 0;
  for (const key of tiles) {
    const a = vertex(key),
      b = vertex(key + down),
      c = vertex(key + down + across),
      d = vertex(key + across);
    // A bilinear saddle lies beneath its higher diagonal. Matching that ridge
    // in both meshes prevents the finer terrain from piercing the wet mud.
    const along = vertices[a * 12 + depthOffset] + vertices[c * 12 + depthOffset];
    const cross = vertices[b * 12 + depthOffset] + vertices[d * 12 + depthOffset];
    indices.set(along < cross ? [a, b, c, a, c, d] : [a, b, d, b, c, d], cursor);
    cursor += 6;
  }
  for (let i = depthOffset; i < vertices.length; i += 12) vertices[i] = Math.max(0, vertices[i]);
  return { vertices, indices };
}

function surface(wetland: Wetland, index: number, tiles: Set<number>) {
  const lake = lakes[index],
    ground = wetland.terrain;
  const bank = new Set<number>();
  const tint = springTint(index);
  const [red, green, blue] = dye[index];
  const mesh = grid(tiles, 11, (vertices, i, key) => {
    const x = key % stride,
      z = Math.floor(key / stride);
    const dx = (ground(x - step, z) - ground(x + step, z)) / (step * 2);
    const dz = (ground(x, z - step) - ground(x, z + step)) / (step * 2);
    const depth = lake.level - ground(x, z);
    const shade = tint(x, z);
    vertices.set(
      [
        x,
        lake.level,
        z,
        0,
        1,
        0,
        dx,
        dz,
        red * shade,
        green * shade,
        blue * shade,
        (depth + 12) / 48,
      ],
      i,
    );
    if (depth > 0) return;
    for (let u = -3; u < 3; u++) for (let v = -3; v < 3; v++) bank.add(key + u * across + v * down);
  });
  return { index, mesh, bank };
}

function shoreline(ground: Wetland["terrain"], index: number, bank: Set<number>) {
  const lake = lakes[index];
  return grid(bank, 7, (vertices, i, key) => {
    const x = key % stride,
      z = Math.floor(key / stride);
    const h = ground(x, z);
    const edge = corners.some((k) => !bank.has(key - k));
    const ridge =
      0.47 * Math.sin(x * 0.361 + z * 0.214) +
      0.34 * Math.cos(z * 0.431) +
      0.19 * Math.sin((x - z) * 0.329);
    const sediment = 0.127 + 0.061 * ridge;
    const relief = edge
      ? -0.48
      : h < lake.level
        ? Math.min(0.086, (lake.level - h) * 0.62)
        : sediment;
    const y = h + relief;
    const dx = (ground(x - step, z) - ground(x + step, z)) / (step * 2);
    const dz = (ground(x, z - step) - ground(x, z + step)) / (step * 2);
    const inv = 1 / Math.hypot(dx, 1, dz);
    vertices.set(
      [
        x,
        y,
        z,
        dx * inv,
        inv,
        dz * inv,
        y - lake.level,
        (lake.level - h + 12) / 48,
        lake.salt,
        0.48 + 0.42 * ridge,
        edge ? 0 : 1,
        edge ? 0 : cover(x, z, h - lake.level, inv, lake.salt),
      ],
      i,
    );
  });
}

export function waterGeometry(wetland: Wetland) {
  const groups = lakes.map(() => new Set<number>());
  wetland.visit((index, x, z) => {
    const key = x + z * stride;
    for (const offset of corners) groups[index].add(key - offset);
  });
  const pools = groups.flatMap((tiles, index) =>
    tiles.size ? [surface(wetland, index, tiles)] : [],
  );
  // Keep the bank bordering the water when two dry fringes reach the same cell.
  const owners = new Map<number, number>();
  for (const { index, bank } of pools) {
    for (const cell of bank) {
      if (!owners.has(cell) || groups[index].has(cell)) owners.set(cell, index);
    }
  }
  return pools.map(({ index, mesh, bank }) => {
    for (const cell of bank) if (owners.get(cell) !== index) bank.delete(cell);
    return { index, mesh, shore: shoreline(wetland.terrain, index, bank) };
  });
}
