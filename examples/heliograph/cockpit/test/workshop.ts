import assert from "node:assert/strict";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Batch, Material, Mesh, MeshData, Renderer } from "@crystal/renderer";

export function workshop(limit = Infinity) {
  const meshes = new Map<Mesh, MeshData>();
  const materials = new Map<Material, number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(data) {
      if (meshes.size === limit) throw Error("Mesh allowance exceeded");
      assert.ok(data.vertices.length > 0 && data.vertices.every(Number.isFinite));
      assert.ok(
        data.indices.length % 3 === 0 && data.indices.every((i) => i < data.vertices.length / 12),
      );
      const mesh = {
        destroy() {
          meshes.delete(mesh);
        },
      };
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial({ variant = 0, surfaceWGSL } = {}) {
      assert.equal(typeof surfaceWGSL, "function");
      assert.ok(variant >= 2400 && variant < 2500);
      const material = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          materials.delete(material);
        },
      };
      materials.set(material, variant);
      return material;
    },
  };
  function points(
    rows: readonly Batch[],
    visit: (point: Vec3, variant: number, id: number) => void,
  ) {
    for (const row of rows) {
      const mesh = meshes.get(row.mesh);
      assert.ok(mesh && row.pbr);
      const kind = materials.get(row.pbr);
      assert.ok(kind);
      const v = mesh.vertices;
      for (const item of row.instances) {
        assert.ok(item.model.every(Number.isFinite));
        for (let i = 0; i < v.length; i += 12)
          visit(
            transformPoint(item.model, [v[i], v[i + 1], v[i + 2]]),
            kind,
            Math.round(v[i + 11] * 10),
          );
      }
    }
  }
  return { renderer, meshes, materials, points };
}
