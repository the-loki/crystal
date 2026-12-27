import type { Optional } from "@crystal/core";
import type { MeshData } from "@crystal/geometry";
import type { Batch, Instance, Mesh, Renderer } from "@crystal/renderer";
import type { Memory, Reservation } from "@crystal/resources";
import { pelvis, torso } from "./armor.ts";
import { sword } from "./blade.ts";
import { cloak, clothBytes } from "./cape.ts";
import { helmet } from "./helm.ts";
import { foot, forearm, glove, shin, shoulder, thigh, upper } from "./limbs.ts";
import { type Bone, type HeroInput, pose } from "./pose.ts";

export type { HeroAction } from "./actions.ts";
export { heroSurfaceWGSL } from "./finish.ts";
export { type HeroInput, type HeroSockets, heroSockets } from "./pose.ts";

function pieces(add: (id: Bone, geometry: MeshData) => void) {
  add("head", helmet());
  add("torso", torso());
  add("hip", pelvis());
  add("blade", sword());
  for (const side of [1, -1]) {
    const key = side > 0 ? "left" : "right";
    add(`${key}Shoulder`, shoulder(side));
    add(`${key}Upper`, upper(side));
    add(`${key}Fore`, forearm(side));
    add(`${key}Fist`, glove(side));
    add(`${key}Thigh`, thigh(side));
    add(`${key}Shin`, shin(side));
    add(`${key}Foot`, foot());
  }
}

export function createHero(
  renderer: Pick<Renderer, "createMesh" | "createMaterial" | "createDynamicMesh">,
  memory?: Memory,
) {
  const batches: Batch[] = [];
  const joints: [Bone, Instance][] = [];
  const initial = pose({ position: [0, 0, 0], yaw: 0, time: 0 });
  let reservation: Optional<Reservation>;
  let animate: Optional<ReturnType<typeof cloak>["update"]>;
  const pbr = renderer.createMaterial({ variant: 400 });
  let triangles = 0,
    bytes = 0,
    closed = false;
  function add(id: Bone, geometry: MeshData, mesh: Mesh) {
    const instance = {
      model: initial.bones[id],
      motionId: `hero-${id}-${batches.length}`,
      roughness: 0.37,
      metallic: 0.65,
    };
    batches.push({ mesh, surface: "custom", pbr, instances: [instance] });
    joints.push([id, instance]);
    triangles += geometry.indices.length / 3;
    bytes += geometry.vertices.byteLength + geometry.indices.byteLength;
  }
  function destroy() {
    if (closed) return;
    closed = true;
    animate = undefined;
    reservation?.release();
    for (const batch of batches) batch.mesh.destroy();
    pbr.destroy();
  }
  try {
    reservation = memory?.reserve("Hero cloak vertices", { ram: clothBytes });
    const cloth = cloak();
    animate = cloth.update;
    animate({ position: [0, 0, 0], yaw: 0, time: 0 }, initial.jacket);
    pieces((id, data) => add(id, data, renderer.createMesh(data)));
    const drape = renderer.createDynamicMesh(cloth);
    add("cape", cloth, drape);
    return {
      batches,
      stats: { triangles, bytes, batches: batches.length, clothBytes },
      update(input: HeroInput) {
        if (!animate) throw Error("Hero has been disposed");
        const { bones, sockets, jacket } = pose(input);
        for (const [joint, instance] of joints) {
          instance.model = bones[joint];
          if (joint === "blade")
            instance.parameter = input.action === "victory" ? (input.phase ?? 0) : 0;
        }
        drape.write(animate(input, jacket));
        return sockets;
      },
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
