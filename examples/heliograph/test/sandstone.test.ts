import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { stationHulls } from "../stations.ts";
import { arch, formations, heading, sandstoneHulls, shoals } from "../terrain/sandstone.ts";
import { heightAt } from "../traffic/test/field.ts";

test("shoals surround the stone feet and preserve the channel and distant elevations", () => {
  const wet = shoals(heightAt);
  for (const u of [-214, 206]) {
    const [x, , z] = arch(u, 0, 0);
    assert.ok(wet(x, z) > -1 && wet(x, z) < 0);
  }
  for (const [x, , z] of [arch(0, 0, 0), [4500, 0, 2800], [2048, 0, 8480], [-4200, 0, 5018]])
    assert.equal(wet(x, z), heightAt(x, z));
});

test("the rock arch leaves a flyable passage between two solid shores", () => {
  const hulls = sandstoneHulls(heightAt);
  const flight = new Set(stationHulls(heightAt).map((h) => JSON.stringify(h)));
  for (const h of hulls) assert.ok(flight.has(JSON.stringify(h)));
  function solid(u: number, y: number, v: number) {
    const [x, , z] = arch(u, y, v);
    return hulls.some(({ center: [a, b, c], size: [w, h, d], yaw = 0 }) => {
      const dx = x - a,
        dz = z - c;
      return (
        Math.abs(y - b) < h / 2 &&
        Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz) < w / 2 &&
        Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz) < d / 2
      );
    });
  }
  for (let u = -55; u <= 55; u += 5)
    for (let v = -330; v <= 330; v += 10)
      for (const y of [8, 65, 105]) assert.ok(!solid(u, y, v), `${u} ${y} ${v}`);
  assert.ok(solid(-208, 64, 0) && solid(208, 64, 0) && solid(0, 208, 0));
});

test("the visible passage has wingtip clearance beside the collision corridor", () => {
  for (const { mesh, instances } of formations(heightAt)) {
    const v = mesh.vertices;
    for (const { model } of instances) {
      if (Math.hypot(model[12] - 4610, model[14] - 5020) > 710) continue;
      for (let i = 0; i < v.length; i += 12) {
        const [x, y, z] = transformPoint(model, [v[i], v[i + 1], v[i + 2]]);
        if (y < 0 || y > 109) continue;
        const dx = x - 4610,
          dz = z - 5020;
        const u = Math.cos(heading) * dx - Math.sin(heading) * dz;
        const along = Math.sin(heading) * dx + Math.cos(heading) * dz;
        if (Math.abs(along) < 330 && Math.abs(u) < 64)
          assert.fail(`channel encroachment at ${[u, y, along]}`);
      }
    }
  }
});

test("all open sandstone rims sit inside the terrain or below water", () => {
  for (const { mesh, instances } of formations(heightAt)) {
    const v = mesh.vertices;
    // The lintel is seated inside the towers at both ends.
    if (instances.length === 1) continue;
    const columns = mesh.indices[2];
    for (const { model } of instances) {
      for (let i = 0; i < columns; i++) {
        const offset = i * 12;
        const [x, y, z] = transformPoint(model, [v[offset], v[offset + 1], v[offset + 2]]);
        assert.ok(y < Math.max(0, heightAt(x, z)), `exposed foot at ${[x, y, z]}`);
      }
    }
    for (let i = 1; i < v.length; i += 12)
      assert.ok(v[i] <= 1.001, "summit exceeds its nominal height");
  }
});

test("the striated fins share closed seams, unit normals and a bounded mesh budget", () => {
  let bytes = 0;
  let rocks = 0;
  for (const {
    mesh: { vertices: v, indices },
    instances,
  } of formations(heightAt)) {
    bytes += v.byteLength + indices.byteLength;
    assert.ok(instances.length > 0);
    for (const { model: m } of instances) if (m[13] < 0 && m[13] > -8 && m[5] + m[13] > 1) rocks++;
    assert.ok(v.every(Number.isFinite));
    for (let i = 0; i < v.length; i += 12)
      assert.ok(Math.abs(Math.hypot(v[i + 3], v[i + 4], v[i + 5]) - 1) < 0.001);
    const stride = indices[2] * 12;
    for (let i = 0; i < v.length; i += stride)
      assert.deepEqual(v.slice(i, i + 6), v.slice(i + stride - 12, i + stride - 6));
  }
  assert.ok(rocks > 160, "the submerged fringe is missing");
  assert.ok(bytes > 0 && bytes < 3 * 1024 ** 2);
});
