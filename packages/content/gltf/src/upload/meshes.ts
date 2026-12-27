import type { Optional } from "@crystal/core";
import type { MeshData } from "@crystal/renderer";
import { check } from "../check.ts";
import type { Rig, SkinData } from "../decode/skin.ts";
import type { Deformation } from "../skinning/backend.ts";
import { cpuSkin } from "../skinning/cpu.ts";
import type { LoadOptions, Parsed } from "./options.ts";

export function requiredAttributes({ primitives }: Parsed) {
  const used = new Set<MeshData>();
  for (const {
    mesh,
    material: { pbr, transparent },
  } of primitives) {
    if (
      pbr &&
      ((mesh.tangents && pbr.normal) ||
        (mesh.vertexAlpha && (transparent || pbr.alphaCutoff !== undefined)))
    )
      used.add(mesh);
  }
  return (data: MeshData) =>
    used.has(data) ? data : { vertices: data.vertices, indices: data.indices };
}

export type Part = Pick<Deformation, "mesh" | "destroy"> & Partial<Pick<Deformation, "update">>;

function tracked(rig: Rig, driver: Deformation): Part {
  let revision = rig.revision;
  return {
    mesh: driver.mesh,
    update() {
      if (revision === rig.revision) return;
      driver.update();
      revision = rig.revision;
    },
    destroy: () => driver.destroy(),
  };
}

export function uploadMesh(options: LoadOptions, data: MeshData, skin: Optional<SkinData>): Part {
  const { renderer, device, memory, skinning = cpuSkin } = options;
  if (!skin) {
    const mesh = renderer.createMesh(data);
    return { mesh, destroy: () => mesh.destroy() };
  }
  check(renderer.createDynamicMesh, "renderer must support dynamic meshes");
  const createMesh = renderer.createDynamicMesh.bind(renderer);
  return tracked(skin.rig, skinning(data, skin, { createMesh, device, memory }));
}
