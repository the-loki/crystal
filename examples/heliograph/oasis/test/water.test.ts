import assert from "node:assert/strict";
import { test } from "node:test";
import { heightAt } from "../../cascade/test/terrain.ts";
import { createWetland, lakes } from "../placement.ts";
import { waterGeometry } from "../water.ts";

test("the surface covers every flooded sample and terminates on dry ground", () => {
  const wetland = createWetland(heightAt);
  try {
    const meshes = waterGeometry(wetland);
    assert.equal(meshes.length, 6);
    const visited = new Set<string>();
    let bytes = 0;
    for (const { index, mesh } of meshes) {
      const { vertices: v, indices } = mesh;
      const { level } = lakes[index];
      assert.ok(v.every(Number.isFinite) && indices.every((i) => i < v.length / 12));
      bytes += v.byteLength + indices.byteLength;
      const boundary = new Set<number>();
      const n = v.length / 12;
      function edge(a: number, b: number) {
        const key = Math.min(a, b) * n + Math.max(a, b);
        if (!boundary.delete(key)) boundary.add(key);
      }
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i],
          b = indices[i + 1],
          c = indices[i + 2];
        const signed =
          (v[b * 12 + 2] - v[a * 12 + 2]) * (v[c * 12] - v[a * 12]) -
          (v[c * 12 + 2] - v[a * 12 + 2]) * (v[b * 12] - v[a * 12]);
        assert.ok(signed > 0);
        edge(a, b);
        edge(b, c);
        edge(c, a);
      }
      for (let i = 0; i < v.length; i += 12) {
        const x = v[i],
          y = v[i + 1],
          z = v[i + 2];
        assert.equal(y, level);
        assert.ok(Math.abs(v[i + 11] * 48 - 12 - Math.max(-12, y - heightAt(x, z))) < 1e-4);
        visited.add(`${index}/${x}/${z}`);
      }
      for (const key of boundary)
        for (const i of [Math.floor(key / n), key % n]) {
          assert.ok(heightAt(v[i * 12], v[i * 12 + 2]) >= level, "Visible edge in deep water");
        }
    }
    wetland.visit((index, x, z) => assert.ok(visited.has(`${index}/${x}/${z}`)));
    assert.ok(bytes < 5 * 1024 * 1024);
  } finally {
    wetland.destroy();
  }
});

test("a straight low pass through the primary pool keeps a 50 m clear water strip", () => {
  const wetland = createWetland(heightAt);
  try {
    for (let i = 0; i <= 130; i++)
      for (const d of [-25, -10, 0, 10, 25]) {
        const x = 4912 + (824 * i) / 130 + 0.609 * d,
          z = 11104 - (632 * i) / 130 + 0.7935 * d;
        assert.equal(wetland.levelAt(x, z), 68);
        assert.ok(heightAt(x, z) < 65);
      }
  } finally {
    wetland.destroy();
  }
});

test("salt and mud aprons dip into the old relief at every perimeter", () => {
  const wetland = createWetland(heightAt);
  try {
    let bytes = 0;
    for (const { index, shore } of waterGeometry(wetland)) {
      const v = shore.vertices,
        I = shore.indices;
      bytes += I.byteLength + v.byteLength;
      assert.ok(v.every(Number.isFinite) && I.every((i) => i < v.length / 12));
      const boundary = new Set<number>(),
        n = v.length / 12;
      const edge = (a: number, b: number) => {
        const key = Math.min(a, b) * n + Math.max(a, b);
        if (!boundary.delete(key)) boundary.add(key);
      };
      for (let i = 0; i < I.length; i += 3) {
        edge(I[i], I[i + 1]);
        edge(I[i + 1], I[i + 2]);
        edge(I[i + 2], I[i]);
      }
      let exposed = 0,
        submerged = 0;
      for (let i = 0; i < v.length; i += 12) {
        const x = v[i],
          y = v[i + 1],
          z = v[i + 2],
          ground = heightAt(x, z);
        assert.ok(y - ground < 0.196 && v[i + 4] > 0);
        if (ground >= lakes[index].level && v[i + 10] > 0.9)
          assert.ok(y - ground > 0.054, "Exposed shoreline lets original sand show through");
        if (ground < lakes[index].level)
          assert.ok(y <= lakes[index].level, "Mud covered wetland water");
        assert.ok(Math.abs(v[i + 6] - (y - lakes[index].level)) < 0.001);
        if (y < lakes[index].level) submerged++;
        if (y > lakes[index].level && y > ground) exposed++;
      }
      for (const key of boundary) {
        for (const i of [Math.floor(key / n), key % n])
          assert.ok(v[i * 12 + 1] < heightAt(v[i * 12], v[i * 12 + 2]) - 0.111);
      }
      assert.ok(exposed >= 106 && submerged >= 115);
    }
    assert.ok(bytes < 5.3 * 1024 * 1024, `Shore geometry ${bytes} bytes`);
  } finally {
    wetland.destroy();
  }
});
