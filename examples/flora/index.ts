import { transform } from "@crystal/geometry";
import type { Batch, Instance, Renderer, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { atlas } from "./atlas.ts";
import { random, type Species, species, turn } from "./mesh.ts";
import { grow } from "./plants.ts";

export { floraSurfaceWGSL } from "./surface.ts";
export type { Species };

export interface Plant {
  kind: Species;
  position: Vec3;
  height: number;
  tint?: Vec3;
  yaw?: number;
}
export interface GroveOptions {
  seed?: number;
  detail?: number;
  wind?: number;
  memory?: Memory;
  device?: GPUDevice;
}
type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
type BatchLevel = {
  batch: Batch & { instances: Instance[]; revision: number };
  triangles: number;
  count: number;
  dirty: boolean;
};

function bands(
  renderer: Factory,
  kind: Species,
  seed: number,
  owned: { destroy(): void }[],
  map?: ReturnType<typeof atlas>,
): BatchLevel[] {
  const id = species.indexOf(kind);
  const pbr = renderer.createMaterial({
    variant: 500 + id,
    ...(map ? { sampler: map.sampler, alphaCutoff: 0.39 } : {}),
  });
  owned.push(pbr);
  return ([0, 1, 2] as const).map((level) => {
    const data = grow(kind, level, seed + id * 1021, !!map);
    const mesh = renderer.createMesh(data);
    owned.push(mesh);
    return {
      batch: {
        mesh,
        pbr,
        ...(map ? { albedoMap: map.view } : {}),
        surface: "custom",
        instances: [],
        revision: 0,
      },
      triangles: data.indices.length / 3,
      count: 0,
      dirty: false,
    };
  });
}

function specimen(
  plant: Plant,
  rng: ReturnType<typeof random>,
  detail: number,
  levels: BatchLevel[],
) {
  const { height: h, position, tint = [1, 1, 1], yaw = rng(0, turn) } = plant;
  if (
    !(Math.fround(h) > 0) ||
    position.length !== 3 ||
    !tint.every((v) => v >= 0) ||
    tint.length !== 3 ||
    ![...position, ...tint, h, yaw].every((v) => Number.isFinite(Math.fround(v)))
  )
    throw RangeError("Invalid plant");
  const width = h * rng(0.84, 1.16);
  const model = transform(position, [0, yaw, 0], [width, h, h * rng(0.86, 1.12)]);
  const instance: Instance = {
    model,
    tint: [tint[0] * rng(0.89, 1.1), tint[1] * rng(0.91, 1.08), tint[2] * rng(0.89, 1.11)],
    roughness: 0.76,
  };
  const threshold = (n: number, min: number) => (Math.max(n * h, min) * detail) ** 2;
  const flex = {
    pine: 0.003,
    cypress: 0.006,
    banyan: 0.001,
    palm: 0.012,
    grass: 0.095,
    lavender: 0.061,
    fern: 0.04,
    shrub: 0.016,
    ivy: 0.018,
    moss: 0,
  }[plant.kind];
  const phase = position[0] * 0.84 + position[2] * 0.53 + rng(-0.55, 0.55);
  return {
    levels,
    instance,
    flex: h * flex,
    phase,
    near: threshold(2.6, 3.5),
    mid: threshold(7, 12),
    far: threshold(50, 35),
    level: -1,
  };
}

type Specimen = ReturnType<typeof specimen>;
function select(item: Specimen, p: Vec3) {
  const m = item.instance.model;
  const distance = (m[12] - p[0]) ** 2 + (m[13] - p[1]) ** 2 + (m[14] - p[2]) ** 2;
  const before = item.level;
  const near = before === 0 ? 1.18 : 1;
  const mid = before === 1 || before === 0 ? 1.18 : 1;
  const far = before >= 0 && before < 3 ? 1.18 : 1;
  if (distance < item.near * near) return 0;
  if (distance < item.mid * mid) return 1;
  if (distance < item.far * far) return 2;
  return 3;
}

function bend(tree: Specimen, time: number, strength: number) {
  const {
    phase,
    flex,
    instance: { model: m },
  } = tree;
  const sway =
    flex * strength * (Math.sin(phase + time * 1.8) + 0.38 * Math.cos(0.5 * phase - time * 3.4));
  m[4] = sway;
  m[6] = sway * 0.36 + flex * strength * 0.25 * Math.sin(time * 2.35 + phase);
}

function append(level: BatchLevel, instance: Instance) {
  const i = level.count++;
  if (level.batch.instances[i] !== instance) {
    level.batch.instances[i] = instance;
    level.dirty = true;
  }
}

function apply(level: BatchLevel) {
  const { batch, count } = level;
  if (level.dirty || batch.instances.length !== count) {
    batch.instances.length = count;
    batch.revision++;
    level.dirty = false;
  }
}

export function createGrove(
  renderer: Factory,
  plants: readonly Plant[],
  options: GroveOptions = {},
) {
  const { seed = 100, detail = 1, memory, wind = 0 } = options;
  if (!Number.isSafeInteger(seed) || !(detail > 0 && detail <= 100) || !(wind >= 0 && wind <= 3))
    throw RangeError("Invalid grove settings");
  if (plants.some((p) => !species.includes(p.kind))) throw RangeError("Unknown plant species");
  const rng = random(seed);
  const owned: { destroy(): void }[] = [];
  const all: BatchLevel[] = [];
  const collection = new Map<Species, BatchLevel[]>();
  const trees: Specimen[] = [];
  const batches: Batch[] = [];
  const reservation = plants.length
    ? memory?.reserve("Plant transforms", { ram: plants.length * 64 })
    : undefined;
  let destroyed = false;
  let atlasBytes = 0;
  let near = 0,
    mid = 0,
    far = 0,
    triangles = 0;
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    for (const item of owned) item.destroy();
    owned.length = trees.length = batches.length = 0;
    for (const level of all) level.batch.instances.length = 0;
    near = mid = far = triangles = atlasBytes = 0;
    collection.clear();
    all.length = 0;
    reservation?.release();
  }
  try {
    const map = plants.length && options.device ? atlas(options.device, memory) : undefined;
    if (map) {
      owned.push(map);
      atlasBytes = map.bytes;
    }
    for (const plant of plants) {
      let levels = collection.get(plant.kind);
      if (!levels) {
        levels = bands(renderer, plant.kind, seed, owned, map);
        collection.set(plant.kind, levels);
        all.push(...levels);
      }
      trees.push(specimen(plant, rng, detail, levels));
    }
  } catch (error) {
    destroy();
    throw error;
  }
  let lastTime = NaN;
  const previous = [NaN, NaN, NaN];
  function update(position: Vec3, time = 0): readonly Batch[] {
    if (destroyed) throw Error("Grove was destroyed");
    if (position.length !== 3 || !position.every(Number.isFinite) || !Number.isFinite(time))
      throw RangeError("Invalid grove view");
    const changed = time !== lastTime;
    if (
      (!wind || !changed) &&
      previous[0] === position[0] &&
      previous[1] === position[1] &&
      previous[2] === position[2]
    )
      return batches;
    for (let i = 0; i < 3; i++) previous[i] = position[i];
    lastTime = time;
    for (const level of all) level.count = 0;
    near = mid = far = triangles = batches.length = 0;
    for (const tree of trees) {
      const level = select(tree, position);
      if (level < 3 && wind && tree.flex && (tree.level !== level || (level < 2 && changed))) {
        bend(tree, time, level === 2 ? 0 : wind);
        tree.levels[level].dirty = true;
      }
      tree.level = level;
      if (level === 3) continue;
      if (level === 0) near++;
      else if (level === 1) mid++;
      else far++;
      append(tree.levels[level], tree.instance);
    }
    for (const level of all) {
      apply(level);
      if (!level.count) continue;
      batches.push(level.batch);
      triangles += level.count * level.triangles;
    }
    return batches;
  }
  return {
    update,
    destroy,
    get batches(): readonly Batch[] {
      return batches;
    },
    get stats() {
      return {
        plants: trees.length,
        near,
        mid,
        far,
        skipped: trees.length - near - mid - far,
        batches: batches.length,
        triangles,
        atlasBytes,
      };
    },
  };
}
