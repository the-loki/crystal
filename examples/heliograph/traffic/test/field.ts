import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import type { Batch, Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { heightmap } from "@crystal/streaming/clipmap";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { allowsRock } from "../../terrain/rocks.ts";
import { createTraffic } from "../index.ts";

const bytes = gunzipSync(readFileSync(new URL("../../assets/basin.bin.gz", import.meta.url)));
export const { heightAt } = heightmap({ ...plateau, values: decodeRelief(bytes, side) });
export const eye: Vec3 = [-558, 489, 2357];

export function inspect(limit = Infinity) {
  const meshes = new Map<Mesh, MeshData>(),
    paints = new Map<Material, number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(data) {
      if (meshes.size === limit) throw Error("mesh limit");
      assert.ok(data.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          meshes.delete(mesh);
        },
      };
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 2000 && variant < 2050);
      const key = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          paints.delete(key);
        },
      };
      paints.set(key, variant);
      return key;
    },
  };
  const build = () => createTraffic(renderer, heightAt, allowsRock);
  function points(batches: readonly Batch[], visit: (p: Vec3, id: number) => void) {
    for (const row of batches) {
      const data = meshes.get(row.mesh);
      assert.ok(data && row.pbr);
      const id = paints.get(row.pbr);
      assert.ok(id);
      const v = data.vertices;
      for (const item of row.instances)
        for (let i = 0; i < v.length; i += 12)
          visit(transformPoint(item.model, [v[i], v[i + 1], v[i + 2]]), id);
    }
  }
  return { meshes, paints, renderer, build, points };
}
