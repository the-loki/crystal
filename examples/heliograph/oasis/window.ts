import { transform } from "@crystal/geometry";
import type { Instance, Vec3 } from "@crystal/renderer";
import { BudgetError, type Memory, type Reservation, type ResourceScope } from "@crystal/resources";
import { reconcile, type ShadowBatch } from "../casters.ts";
import { kinds, type Root, scatter, type Tile } from "./fringe.ts";
import type { Wetland } from "./placement.ts";

function seedling(root: Root) {
  const { x, y, z, dx, dz, id, yaw, tint, size, span } = root;
  const model = transform([x, y, z], [0, yaw, 0], [span, size, span * (0.619 + 0.37 * tint)]);
  model[1] = dx * model[0] + dz * model[2];
  model[9] = dx * model[8] + dz * model[10];
  const rest: Instance = { model, motionId: -9100000000 - id };
  const silver = 0.78 + 0.43 * tint;
  const color: Vec3 = [0.647 + 0.671 * tint, silver, 1.054 - 0.321 * tint];
  const live: Instance = { model: model.slice(), motionId: `oasis/rush/${id}`, tint: color };
  const phase = 0.41 * x + 0.309 * z + 0.73 * tint;
  return { root, rest, live, phase };
}

export type Seedling = ReturnType<typeof seedling>;
interface Resident {
  lease?: Reservation;
  plants: Seedling[];
  outer: boolean;
}

function field(wet: Wetland, memory?: Memory) {
  const cells = new Map<Tile, Resident>();
  function load(tile: Tile, outer: boolean) {
    const current = cells.get(tile);
    if (current?.outer === outer) return true;
    if (current) release(tile);
    const all = scatter(tile, wet);
    const roots = outer ? all.filter((r) => r.kind === "reed" || r.kind === "scrub") : all;
    const cell: Resident = { plants: [], outer };
    try {
      if (memory && roots.length)
        cell.lease = memory.reserve("Wetland cover transforms", { ram: roots.length * 32 * 4 });
      cell.plants = roots.map(seedling);
      cells.set(tile, cell);
      return true;
    } catch (error) {
      cell.lease?.release();
      if (error instanceof BudgetError) return false;
      throw error;
    }
  }
  function release(tile: Tile) {
    cells.get(tile)?.lease?.release();
    cells.delete(tile);
  }
  return { cells, load, release };
}

export function windowed(
  tiles: Tile[],
  wet: Wetland,
  shadows: ShadowBatch[],
  scope: ResourceScope,
  memory?: Memory,
) {
  const ram = tiles.reduce((n, t) => n + t.cells.byteLength, 0);
  const take = memory?.reserve("Wetland cover index", { ram });
  if (take) scope.defer(() => take.release());
  const { cells, load, release } = field(wet, memory);
  const shade = kinds.map(() => new Map<number, Instance>());
  const active: Seedling[] = [];
  const next = new Set<Tile>();
  scope.defer(() => {
    for (const tile of cells.keys()) release(tile);
    for (const b of shadows) b.instances.length = 0;
    tiles.length = active.length = 0;
    next.clear();
  });
  let center: Vec3 = [Infinity, Infinity, Infinity];
  let blocked = 0;
  return (eye: Vec3) => {
    const x = 24 * Math.round(eye[0] / 24);
    const z = 24 * Math.round(eye[2] / 24);
    const y = 12 * Math.round(eye[1] / 12);
    const move = x !== center[0] || y !== center[1] || z !== center[2];
    if (!move && (!blocked || !memory || memory.status().ram.used >= blocked)) return active;
    center = [x, y, z];
    blocked = 0;
    active.length = 0;
    next.clear();
    const altitude = (y - 70) ** 2;
    if (altitude < 278 ** 2)
      for (const tile of tiles) {
        if ((tile.x - x) ** 2 + (tile.z - z) ** 2 + altitude < 278 ** 2) next.add(tile);
      }
    for (const tile of cells.keys()) if (!next.has(tile)) release(tile);
    for (const tile of next) {
      const outer = (tile.x - x) ** 2 + (tile.z - z) ** 2 + altitude > 226 ** 2;
      if (!load(tile, outer)) {
        blocked = 1;
        continue;
      }
      const resident = cells.get(tile);
      if (!resident) continue;
      for (const item of resident.plants) {
        const { root, rest } = item;
        const d = (root.x - x) ** 2 + (root.y - y) ** 2 + (root.z - z) ** 2;
        if (d <= 228 ** 2) active.push(item);
        if (d < 83 ** 2 && root.size > 0.537)
          shade[kinds.indexOf(root.kind)].set(-9100000000 - root.id, rest);
      }
    }
    if (blocked && memory) blocked = memory.status().ram.used;
    for (let i = 0; i < shade.length; i++) reconcile(shadows[i], shade[i]);
    return active;
  };
}
