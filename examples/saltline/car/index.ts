import { transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, Mesh, Renderer } from "@crystal/renderer";
import { geometry } from "./build.ts";
import { finishes, type Kind, spinning } from "./finishes.ts";
import { carRestHeight, sat } from "./kit.ts";
import { rig, type WheelPose } from "./motion.ts";

export { carSurfaceWGSL } from "./finishes.ts";
export type { WheelPose };
export { carRestHeight };
export interface CarOptions {
  id?: string | number;
  paint?: Vec3;
  lod?: "hero" | "rival";
}
type Port = Pick<Renderer, "createMesh" | "createMaterial">;
interface Piece {
  kind: Kind;
  mesh: Mesh;
  pbr: Material;
  triangles: number;
}
interface Shared {
  pieces: Piece[];
  users: number;
}
const models = new WeakMap<Port, Map<boolean, Shared>>();
let serial = 0;
const stand = transform([0, carRestHeight, 0]);
const vermilion: Vec3 = [1, 0.071, 0.012];

function release(pieces: Piece[]) {
  for (const piece of pieces) {
    piece.mesh.destroy();
    piece.pbr.destroy();
  }
}
function acquire(renderer: Port, hero: boolean) {
  const levels = models.get(renderer) ?? new Map<boolean, Shared>();
  let shared = levels.get(hero);
  if (!shared) {
    const pieces: Piece[] = [];
    try {
      for (const { kind, data } of geometry(hero)) {
        const mesh = renderer.createMesh(data);
        try {
          const pbr = renderer.createMaterial({
            variant: finishes[kind][0],
            ...(kind === "glass" ? { opacity: 0.344, coat: 0.92, coatRoughness: 0.094 } : {}),
            ...(kind === "paint" ? { coat: 1, coatRoughness: 0.135 } : {}),
          });
          pieces.push({ kind, mesh, pbr, triangles: data.indices.length / 3 });
        } catch (error) {
          mesh.destroy();
          throw error;
        }
      }
    } catch (error) {
      release(pieces);
      throw error;
    }
    shared = { pieces, users: 0 };
    levels.set(hero, shared);
    models.set(renderer, levels);
  }
  shared.users++;
  const resource = shared;
  return {
    pieces: shared.pieces,
    drop() {
      if (--resource.users === 0) {
        release(resource.pieces);
        levels.delete(hero);
      }
    },
  };
}

export function createCar(
  renderer: Port,
  { id = ++serial, paint = vermilion, lod = "hero" }: CarOptions = {},
) {
  if (paint.length !== 3 || !paint.every((t) => Number.isFinite(t) && t >= 0))
    throw RangeError("Invalid car paint");
  const frame = rig(),
    model = acquire(renderer, lod === "hero");
  let released = false,
    triangles = 0;
  const lamps: Instance[] = [],
    jets: Instance[] = [];
  const batches: Batch[] = model.pieces.map(({ kind, mesh, pbr, triangles: count }) => {
    const [, roughness, metallic, emissive] = finishes[kind];
    const matrices = spinning(kind)
      ? frame.rollers
      : kind === "caliper"
        ? frame.brakes
        : [frame.body];
    triangles += count * matrices.length;
    const instances = matrices.map(
      (model, i): Instance => ({
        model,
        motionId: `salt/${id}/${kind}/${i}`,
        roughness,
        metallic,
        emissive,
        ...(kind === "paint" ? { tint: paint } : {}),
      }),
    );
    if (kind === "rear") lamps.push(...instances);
    if (kind === "thrust") jets.push(...instances);
    return {
      mesh,
      pbr,
      instances,
      surface: "custom",
      castShadow: kind !== "glass",
      transparent: kind === "glass",
    };
  });
  frame.update(stand);
  function update(chassis: Float32Array, wheels?: readonly WheelPose[], brake = 0, boost = 0) {
    if (released) throw Error("Car has been released");
    frame.update(chassis, wheels);
    for (const item of lamps) item.emissive = finishes.rear[3] + sat(brake) * 6;
    for (const item of jets) item.emissive = finishes.thrust[3] + sat(boost) * 7;
  }
  function destroy() {
    if (released) return;
    released = true;
    model.drop();
  }
  return { batches, triangles, update, destroy };
}
export type Car = ReturnType<typeof createCar>;

export function groupCars(cars: readonly Car[]): Batch[] {
  const groups = new Map<Mesh, Batch & { instances: Instance[] }>();
  for (const car of cars)
    for (const batch of car.batches) {
      let group = groups.get(batch.mesh);
      if (!group) {
        group = { ...batch, instances: [] };
        groups.set(batch.mesh, group);
      }
      group.instances.push(...batch.instances);
    }
  return Array.from(groups.values());
}
