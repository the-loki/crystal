import type { MeshData } from "@crystal/geometry";
import type { Batch, Instance, Material, Renderer } from "@crystal/renderer";
import { guardModel } from "./guard.ts";
import { enamels, insignia } from "./insignia.ts";
import type { State } from "./motion.ts";
import { type FoeInput, foePose, foeSpecs, type Kind } from "./pose.ts";
import { wardenModel } from "./warden.ts";
import { wingModel } from "./wing.ts";

export { foeSurfaceWGSL } from "./finish.ts";
export { type FoeAction, type FoeInput, type FoeSockets, foeSockets, foeSpecs } from "./pose.ts";

const models = { guard: guardModel, wing: wingModel, warden: wardenModel };
const variants = { guard: 550, wing: 551, warden: 552 };
interface SlotGroup {
  kind: Kind;
  bone: string;
  instances: Instance[];
  response: number;
}
function charge({ action, fall, alarm }: State, bone: string) {
  if (!alarm) return -fall;
  const focus =
    action === "shoot"
      ? bone === "cannon" || bone === "iris"
      : action === "storm"
        ? bone === "off" || bone === "wings"
        : action === "awaken"
          ? bone === "wings" || bone === "halo"
          : bone === "blade";
  return alarm * (focus ? 1 : bone === "chest" || bone === "fore" ? 0.42 : 0.19);
}
function contact(kind: Kind, bone: string) {
  if (kind === "wing") return bone === "outer" ? 0.12 : bone === "vanes" ? 0.48 : 1;
  if (kind === "warden") {
    if (bone === "shin" || bone === "thigh") return 1;
    return bone === "hip" || bone === "boot" || bone === "off" ? 0.59 : 0.08;
  }
  return bone === "chest" || bone === "hip" || bone === "off" ? 1 : 0.29;
}

function dress(sample: FoeInput, slot: number) {
  const pose = foePose(slot, sample);
  const { bones } = pose;
  if (foeSpecs[slot].kind === "guard" && sample.visible !== false)
    bones.crest = insignia(slot, bones.head[0], bones.off[0]);
  return pose;
}

export function createFoes(renderer: Pick<Renderer, "createMesh" | "createMaterial">) {
  const batches: Batch[] = [],
    groups: SlotGroup[] = [],
    surfaces: Material[] = [];
  let closed = false,
    bytes = 0;
  const triangles = { guard: 0, wing: 0, warden: 0 };
  function destroy() {
    if (closed) return;
    closed = true;
    for (const { mesh } of batches) mesh.destroy();
    for (const material of surfaces) material.destroy();
  }
  function update(inputs: readonly FoeInput[]) {
    if (closed) throw Error("Enemy rig is disposed");
    if (inputs.length !== foeSpecs.length) throw RangeError("Expected six enemy slots");
    const poses = inputs.map(dress);
    for (const group of groups) {
      const { kind, bone, instances } = group;
      let count = 0;
      for (let slot = 0; slot < poses.length; slot++) {
        if (foeSpecs[slot].kind !== kind || inputs[slot].visible === false) continue;
        const { bones, move } = poses[slot];
        for (const [i, model] of bones[bone].entries()) {
          instances[count] ??= { model };
          const instance = instances[count];
          instance.model = model;
          if (kind === "guard" && bone !== "blade") instance.tint = enamels[slot];
          instance.motionId = slot * 32 + i;
          instance.roughness = charge(move, bone);
          instance.metallic = kind === "warden" ? move.open : 0;
          instance.parameter = move.hit * group.response;
          count++;
        }
      }
      instances.length = count;
    }
    return poses.map(({ sockets }) => sockets);
  }
  try {
    for (const kind of ["guard", "wing", "warden"] as const) {
      const pbr = renderer.createMaterial({ variant: variants[kind] });
      surfaces.push(pbr);
      const slot = foeSpecs.findIndex((spec) => spec.kind === kind);
      const { bones } = dress({ position: [0, 0, 0], yaw: 0, time: 0 }, slot);
      const parts: Record<string, MeshData> = models[kind]();
      for (const [bone, data] of Object.entries(parts)) {
        const instances: Instance[] = [];
        triangles[kind] += (data.indices.length / 3) * bones[bone].length;
        bytes += data.vertices.byteLength + data.indices.byteLength;
        groups.push({ kind, bone, instances, response: contact(kind, bone) });
        batches.push({ pbr, mesh: renderer.createMesh(data), instances, surface: "custom" });
      }
    }
    return { batches, stats: { triangles, bytes, batches: batches.length }, update, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
