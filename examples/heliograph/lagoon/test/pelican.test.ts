import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import type { MeshData, Vec3 } from "@crystal/renderer";
import { poseBird } from "../birds.ts";
import { flight, formations } from "../flock.ts";
import { pelican, shoulder, wrist } from "../pelican.ts";

function extreme({ vertices: v }: MeshData, axis: number) {
  let min = Infinity,
    max = -Infinity;
  for (let j = axis; j < v.length; j += 12) {
    min = Math.min(min, v[j]);
    max = Math.max(max, v[j]);
  }
  return [min, max];
}

test("a broad span, folded neck and dark flight feathers survive the distance mesh", () => {
  for (const fine of [false, true]) {
    const meshes = pelican(fine);
    const [body, left, right, port, starboard] = meshes;
    assert.equal(meshes.length, 5);
    for (const mesh of meshes) {
      assert.ok(mesh.vertices.every(Number.isFinite));
      assert.ok(mesh.indices.every((i) => i < mesh.vertices.length / 12));
    }
    assert.ok(meshes.reduce((n, m) => n + m.indices.length / 3, 0) < (fine ? 6200 : 590));
    const [tail, bill] = extreme(body, 2);
    assert.ok(bill - tail > 1.25 && bill - tail < 1.65);
    const reach = shoulder[0] + wrist[0] + extreme(starboard, 0)[1];
    assert.ok(reach > 1.26 && reach < 1.53);
    assert.equal(extreme(starboard, 0)[1], -extreme(port, 0)[0]);
    assert.equal(extreme(right, 0)[1], -extreme(left, 0)[0]);
    let black = 0,
      white = 0;
    for (let i = 8; i < starboard.vertices.length; i += 12) {
      if (starboard.vertices[i] < 0.1) black++;
      if (starboard.vertices[i] > 0.65) white++;
    }
    assert.ok(black >= 3 && white >= 3);
  }
});

test("joint motion never leaves a gap or puts a wing tip underwater", () => {
  const clear: Vec3 = [0, 6000, 0];
  const full = pelican(true);
  for (let frame = 0; frame < 450; frame++) {
    const sample = flight(formations[0], frame % 11, frame / 15, clear);
    const models = poseBird(sample, 1);
    for (const s of [-1, 1]) {
      const side = s < 0 ? 1 : 2;
      const mid = models[side],
        tip = models[side + 2];
      const distal = transformPoint(mid, [wrist[0] * s, wrist[1], wrist[2]]);
      assert.ok(distal.every((v, i) => Math.abs(v - tip[12 + i]) < 0.001));
      const v = full[side + 2].vertices;
      for (let j = 0; j < v.length; j += 12) {
        const y = tip[1] * v[j] + tip[5] * v[j + 1] + tip[9] * v[j + 2] + tip[13];
        if (y < 0.16) assert.fail("Wing clipped the water");
      }
    }
  }
});

test("the pelican breast closes with outward normals at the bow of its profile", () => {
  const { vertices: v } = pelican(true)[0];
  let sampled = 0;
  for (let i = 0; i < v.length; i += 12) {
    if (Math.abs(v[i + 2] - 0.347) > 0.0001 || Math.abs(v[i + 1] - 0.08) > 0.0001) continue;
    assert.ok(v[i + 5] > 0.8, `Breast normal reversed: ${v[i + 5]}`);
    sampled++;
  }
  assert.ok(sampled > 6);
});

test("distant primary feathers retain an upward top normal on each side", () => {
  for (const { vertices: v } of pelican(false).slice(3)) {
    let n = 0;
    for (let i = 0; i < v.length; i += 12) {
      if (Math.abs(v[i]) < 0.57 || v[i + 1] < 0.036 || v[i + 1] <= v[i + 7] * 0.043 + 0.003)
        continue;
      n++;
      assert.ok(v[i + 4] > 0.75, `Inverted distal upper wing normal: ${v[i + 4]}`);
    }
    assert.ok(n >= 2);
  }
});
