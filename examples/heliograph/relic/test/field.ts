import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import type { Vec3 } from "@crystal/geometry";
import type { Material, Mesh, MeshData, Renderer } from "@crystal/renderer";
import { heightmap } from "@crystal/streaming/clipmap";
import type { Collider } from "../../flight/terrain.ts";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { createRelic } from "../index.ts";

const bytes = gunzipSync(readFileSync(new URL("../../assets/basin.bin.gz", import.meta.url)));
export const { heightAt } = heightmap({ ...plateau, values: decodeRelief(bytes, side) });

export function gap(hulls: readonly Collider[], [x, y, z]: Vec3) {
  let near = Infinity;
  for (const {
    center: [a, b, c],
    size: [w, h, d],
    yaw = 0,
  } of hulls) {
    const dx = x - a,
      dz = z - c;
    const u = Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz) - w * 0.5;
    const v = Math.abs(Math.cos(yaw) * dz + Math.sin(yaw) * dx) - d * 0.5;
    near = Math.min(
      near,
      Math.hypot(Math.max(0, u), Math.max(0, v), Math.max(0, Math.abs(y - b) - h * 0.5)),
    );
  }
  return near;
}

export function field(limit = Infinity) {
  const meshes = new Map<Mesh, MeshData>(),
    paints = new Map<Material, number>();
  const renderer: Pick<Renderer, "createMesh" | "createMaterial"> = {
    createMesh(data) {
      if (meshes.size === limit) throw Error("mesh budget");
      assert.ok(data.vertices.length && data.vertices.every(Number.isFinite));
      const mesh = {
        destroy() {
          assert.ok(meshes.delete(mesh));
        },
      };
      meshes.set(mesh, data);
      return mesh;
    },
    createMaterial({ variant = 0 } = {}) {
      assert.ok(variant >= 2100 && variant < 2200);
      const pbr = {
        masked: false,
        maskRevision: 0,
        invalidateMask() {},
        destroy() {
          assert.ok(paints.delete(pbr));
        },
      };
      paints.set(pbr, variant);
      return pbr;
    },
  };
  return { city: createRelic(renderer, heightAt), meshes, paints };
}
