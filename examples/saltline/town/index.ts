import { transform } from "@crystal/geometry";
import type { Batch, Instance, Material, MeshData, Renderer, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { architecture } from "./houses.ts";
import { type Kind, type Parcel, survey } from "./plan.ts";
import { streets } from "./streets.ts";
import { signs } from "./surface.ts";

export { townSurfaceWGSL } from "./surface.ts";
export { terrace } from "./terrain.ts";

type Factory = Pick<Renderer, "createMesh" | "createMaterial">;
interface TownOptions {
  device?: GPUDevice;
  memory?: Memory;
}

function group(renderer: Factory, material: Material, data: MeshData, albedo?: GPUTextureView) {
  const instances: Instance[] = [];
  const batch: Batch & { revision: number } = {
    mesh: renderer.createMesh(data),
    instances,
    revision: 0,
    pbr: material,
    surface: "custom",
    ...(albedo ? { albedoMap: albedo } : {}),
  };
  return { batch, instances, triangles: data.indices.length / 3, count: 0, dirty: false };
}
type Group = ReturnType<typeof group>;

function placement(p: Parcel, levels: Group[]) {
  const { width, scale, depth, yaw, position } = p;
  const model = transform(
    position,
    [0, yaw, 0],
    p.type === "palace" || p.type === "cinema" ? 1 : [width / 10, scale, depth / 9],
  );
  const hill = p.lane > 28;
  const t = Math.sin(p.d * 38.32) * (hill ? 0.172 : 0.076);
  const tone = hill ? 0.784 + 0.201 * Math.sin(p.d * 0.338 + p.lane * 0.703) : 1;
  const landmark = p.type === "tower" || p.type === "church";
  const instance: Instance = {
    model,
    tint: [tone + t, tone * 0.986 + t * 0.81, 0.393 + 0.607 * tone - t * 0.64],
  };
  return { instance, landmark, levels, old: -1 };
}
type Address = ReturnType<typeof placement>;

function select(parcel: Address, position: Vec3) {
  const {
    instance: { model: m },
    landmark,
    old,
  } = parcel;
  const squared =
    (m[12] - position[0]) ** 2 + (m[13] - position[1]) ** 2 + (m[14] - position[2]) ** 2;
  const near = landmark ? 178 : 58;
  const mid = landmark ? 425 : 152;
  const far = landmark ? 1520 : 813;
  if (squared < near * near * (old === 0 ? 1.18 : 1)) return 0;
  if (squared < mid * mid * (old === 1 || old === 0 ? 1.18 : 1)) return 1;
  if (squared < far * far * (old >= 0 && old < 3 ? 1.18 : 1)) return 2;
  return 3;
}

function append(g: Group, value: Instance) {
  const slot = g.count++;
  if (g.instances[slot] !== value) {
    g.dirty = true;
    g.instances[slot] = value;
  }
}
function finish(g: Group, batches: Batch[]) {
  if (g.dirty || g.instances.length !== g.count) {
    g.instances.length = g.count;
    g.batch.revision++;
    g.dirty = false;
  }
  if (g.count) batches.push(g.batch);
  return g.count * g.triangles;
}

export function createTown(renderer: Factory, { device, memory }: TownOptions = {}) {
  const { parcels, plants } = survey();
  const groups: Group[] = [];
  const roads: Group[] = [];
  const entries: Address[] = [];
  const batches: Batch[] = [];
  const reflections: Batch[] = [];
  const owned: { destroy(): void }[] = [];
  const root: Instance = { model: transform() };
  let demolished = false;
  let atlasBytes = 0,
    landmarks = 0,
    triangles = 0;
  const counts = [0, 0, 0, 0];
  const previous = [NaN, NaN, NaN];
  function destroy() {
    if (demolished) return;
    demolished = true;
    for (const object of owned) object.destroy();
    for (const g of groups) {
      g.instances.length = 0;
      g.batch.mesh.destroy();
    }
    reflections.length = 0;
    groups.length =
      entries.length =
      roads.length =
      batches.length =
      owned.length =
      plants.length =
        0;
    atlasBytes = landmarks = triangles = 0;
    counts.fill(0);
  }
  try {
    const matrices = memory?.reserve("Town transforms", { ram: (1 + parcels.length) * 64 });
    if (matrices) owned.push({ destroy: () => matrices.release() });
    const atlas = device ? signs(device, memory) : undefined;
    if (atlas) {
      owned.push(atlas);
      atlasBytes = atlas.bytes;
    }
    const material = renderer.createMaterial({
      variant: 600,
      ...(atlas ? { sampler: atlas.sampler } : {}),
    });
    owned.push(material);
    const add = (mesh: MeshData) => {
      const g = group(renderer, material, mesh, atlas?.view);
      groups.push(g);
      return g;
    };
    const library = new Map<Kind, Group[]>();
    for (const parcel of parcels) {
      let family = library.get(parcel.type);
      if (!family) {
        family = [
          add(architecture(parcel.type, 0)),
          add(architecture(parcel.type, 1)),
          add(architecture(parcel.type, 2)),
        ];
        library.set(parcel.type, family);
      }
      entries.push(placement(parcel, family));
    }
    for (const family of library.values()) {
      // At 128px per cube face, rails and sills are smaller than a probe texel.
      const group = family[2];
      const instances = entries.filter((p) => p.levels === family).map((p) => p.instance);
      reflections.push({ mesh: group.batch.mesh, instances });
    }
    for (let i = 0; i < 3; i++) roads.push(add(streets(i)));
  } catch (error) {
    destroy();
    throw error;
  }
  function update(position: Vec3): readonly Batch[] {
    if (demolished) throw Error("Town was destroyed");
    if (position.length !== 3 || !position.every(Number.isFinite))
      throw RangeError("Invalid town camera");
    if (position[0] === previous[0] && position[1] === previous[1] && position[2] === previous[2])
      return batches;
    for (let i = 0; i < 3; i++) previous[i] = position[i];
    counts.fill(0);
    for (const g of groups) g.count = 0;
    landmarks = triangles = batches.length = 0;
    for (const parcel of entries) {
      const level = select(parcel, position);
      counts[level]++;
      parcel.old = level;
      if (level === 3) continue;
      if (parcel.landmark) landmarks++;
      append(parcel.levels[level], parcel.instance);
    }
    for (const g of roads) append(g, root);
    for (const g of groups) triangles += finish(g, batches);
    return batches;
  }
  return {
    plants,
    reflections,
    update,
    destroy,
    get batches(): readonly Batch[] {
      return batches;
    },
    get stats() {
      return {
        buildings: entries.length,
        landmarks,
        near: counts[0],
        mid: counts[1],
        far: counts[2],
        skipped: counts[3],
        triangles,
        batches: batches.length,
        atlasBytes,
        plants: plants.length,
      };
    },
  };
}
