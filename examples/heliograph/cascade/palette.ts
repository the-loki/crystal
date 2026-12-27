import { type MeshData, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Material, Mesh, Renderer } from "@crystal/renderer";
import type { ResourceScope } from "@crystal/resources";
import { type Plant, plants, stand } from "./flora.ts";
import { type Stone, travertine } from "./ledge.ts";

export type Port = Pick<Renderer, "createMesh" | "createMaterial" | "createDynamicMesh">;
export type Palette = ReturnType<typeof palette>;

export function palette(renderer: Port, scope: ResourceScope) {
  const paints = new Map<number, Material>();
  function material(variant: number) {
    let pbr = paints.get(variant);
    if (!pbr) {
      pbr = scope.own(renderer.createMaterial({ variant }));
      paints.set(variant, pbr);
    }
    return pbr;
  }
  const stoneTemplates = new Map<number, Mesh>();
  function rockRows(stones: Stone[], id: string, salt = false): Batch[] {
    const rows: Batch[] = [];
    for (let i = 0; i < 4; i++) {
      const pieces = stones.filter((s) => s.shape === i);
      if (!pieces.length) continue;
      let mesh = stoneTemplates.get(i);
      if (!mesh) {
        mesh = scope.own(renderer.createMesh(travertine(i)));
        stoneTemplates.set(i, mesh);
      }
      const instances = pieces.map(({ center, size, yaw, wet, oxide }, j) => ({
        model: transform(center, [0, yaw, 0], size),
        roughness: wet,
        metallic: oxide,
        motionId: `cascade/${id}/stone/${i}/${j}`,
      }));
      rows.push({
        mesh,
        instances,
        surface: "custom",
        pbr: material(salt ? 2312 : 2303),
        castShadow: true,
        revision: 0,
      });
    }
    return rows;
  }

  let leaves: Mesh[][];
  function vegetation(roots: Plant[], id: string) {
    leaves ??= [plants(), plants(false)].map((group) =>
      group.map((model) => scope.own(renderer.createMesh(model))),
    );
    const foliage = leaves[0].map((mesh, kind) => {
      const row: Batch = {
        mesh,
        instances: [],
        surface: "custom",
        pbr: material(2304),
        castShadow: false,
      };
      const bend = stand(
        roots.filter((r) => r.kind === kind),
        `${id}/${kind}`,
      );
      return { rows: [row, { ...row, mesh: leaves[1][kind] }], bend };
    });
    return (batches: Batch[], eye: Vec3, time: number, craft?: Vec3) => {
      for (const { rows, bend } of foliage) {
        const parts = bend(eye, time, craft);
        for (const [k, row] of rows.entries()) {
          row.instances = parts[k];
          if (row.instances.length) batches.push(row);
        }
      }
    };
  }
  function piece(
    id: string,
    data: MeshData,
    variant: number,
    instance: Instance,
    transparent = false,
  ): Batch {
    const mesh = scope.own(renderer.createMesh(data));
    return {
      mesh,
      pbr: material(variant),
      surface: "custom",
      instances: [{ ...instance, motionId: `cascade/${id}` }],
      transparent,
      castShadow: false,
      revision: 0,
    };
  }
  return { piece, rockRows, vegetation };
}
