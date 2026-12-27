import assert from "node:assert/strict";
import { test } from "node:test";
import { heightAt } from "../../cascade/test/terrain.ts";
import { createWetland, lakes } from "../placement.ts";
import { waterGeometry } from "../water.ts";

test("Neighbouring lakes never paint two different shorelines on the same terrain cell", () => {
  const wetland = createWetland(heightAt);
  try {
    const used = new Set<number>();
    for (const { shore } of waterGeometry(wetland)) {
      const { vertices, indices } = shore;
      for (let i = 0; i < indices.length; i += 6) {
        const a = indices[i] * 12;
        const tile = vertices[a] + 16384 * vertices[a + 2];
        assert.ok(!used.has(tile), `Overlapping shore at ${vertices[a]},${vertices[a + 2]}`);
        used.add(tile);
      }
    }
  } finally {
    wetland.destroy();
  }
});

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

test("brine depth interpolates identically on the water and wet mud across every shoreline cell", () => {
  const wet = createWetland(heightAt);
  try {
    for (const { mesh, shore } of waterGeometry(wet)) {
      const v = mesh.vertices,
        w = shore.vertices;
      const key = (x: number, z: number) => x + 16384 * z;
      const cols = new Map<number, number>();
      for (let i = 0; i < v.length; i += 12) cols.set(key(v[i], v[i + 2]), v[i + 11]);
      const projection = new Map<number, number>();
      for (let j = 0; j < mesh.indices.length; j += 3) {
        const abc = [mesh.indices[j], mesh.indices[j + 1], mesh.indices[j + 2]].map((k) => 12 * k);
        const x = abc.reduce((n, k) => n + v[k], 0),
          z = abc.reduce((n, k) => n + v[k + 2], 0);
        projection.set(key(x, z), abc.reduce((n, k) => n + v[k + 11], 0) / 3);
      }
      for (let j = 0; j < w.length; j += 12) {
        const x = w[j],
          z = w[j + 2],
          d = cols.get(key(x, z));
        if (d !== undefined)
          assert.ok(Math.abs(w[j + 7] - d) < 0.000001, `Depth mismatch at ${x},${z}`);
      }
      let edges = 0;
      for (let j = 0; j < shore.indices.length; j += 3) {
        const abc = [shore.indices[j], shore.indices[j + 1], shore.indices[j + 2]].map(
          (k) => 12 * k,
        );
        if (!abc.some((k) => w[k + 6] <= 0) || !abc.some((k) => w[k + 6] > 0)) continue;
        const x = abc.reduce((n, k) => n + w[k], 0),
          z = abc.reduce((n, k) => n + w[k + 2], 0);
        if (!abc.every((k) => cols.has(key(w[k], w[k + 2])))) continue;
        const d = projection.get(key(x, z));
        assert.ok(
          d !== undefined && Math.abs(d - abc.reduce((n, k) => n + w[k + 7], 0) / 3) < 0.000001,
          "Water diagonal differs from exposed mud",
        );
        edges++;
      }
      assert.ok(edges >= 54);
    }
  } finally {
    wet.destroy();
  }
});
test("wet mud covers the active bank through the middle of each 8 m saddle", () => {
  const wet = createWetland(heightAt);
  try {
    let visible = 0,
      holes = 0;
    for (const { shore, index } of waterGeometry(wet)) {
      const v = shore.vertices,
        i = shore.indices;
      for (let j = 0; j < i.length; j += 3) {
        const a = i[j] * 12,
          b = i[j + 1] * 12,
          c = i[j + 2] * 12;
        if (!v[a + 10] || !v[b + 10] || !v[c + 10]) continue;
        const x = (v[a] + v[b] + v[c]) / 3,
          z = (v[a + 2] + v[b + 2] + v[c + 2]) / 3;
        const h = wet.terrain(x, z);
        if (h < lakes[index].level) continue;
        visible++;
        if ((v[a + 1] + v[b + 1] + v[c + 1]) / 3 < h - 0.019) holes++;
      }
    }
    assert.ok(visible > 25000);
    assert.equal(holes, 0, `${holes}/${visible} holes`);
  } finally {
    wet.destroy();
  }
});
