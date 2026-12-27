import assert from "node:assert/strict";
import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { relicSites } from "../index.ts";
import { world } from "../placement.ts";
import { field } from "./field.ts";

test("Lift walls, turbine halls and cooling stacks have one finish per exposed surface", () => {
  const { city, meshes } = field();
  try {
    for (const { position } of relicSites) city.update(position, 21, 1, position, 0);
    for (const mesh of meshes.values()) assertDistinctFaces(mesh);
  } finally {
    city.destroy();
  }
});

test("no single shell or residential mesh covers both shore approaches", () => {
  const { city, meshes } = field();
  try {
    const p = relicSites[0].position;
    const rows = city.update(p, 21, 1, p, 0);
    for (const row of rows) {
      const v = meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      let low = Infinity,
        high = -Infinity;
      for (let i = 0; i < v.length; i += 12) {
        low = Math.min(low, v[i]);
        high = Math.max(high, v[i]);
      }
      assert.ok(
        high - low < 1200,
        `a ${Math.round(high - low)} m mesh would pollute unrelated shore probes`,
      );
    }
    assert.ok(rows.length <= 64, "keep the complete district in a modest number of submissions");
  } finally {
    city.destroy();
  }
});

test("the upper river drops distant balcony and freight detail but revisiting restores it", () => {
  const { city, meshes, paints } = field();
  function view(u: number, y: number, v: number) {
    const p = world(u, y, v);
    const rows = city.update(p, 14, 1, p, 1);
    let wheels = 0,
      proxy = 0,
      canvas = 0,
      total = 0,
      bays = 0,
      cargo = 0;
    for (const row of rows) {
      const m = meshes.get(row.mesh);
      assert.ok(m);
      const tris = (m.indices.length / 3) * row.instances.length;
      total += tris;
      if (row.pbr && paints.get(row.pbr) === 2101) wheels += tris;
      if (row.pbr && paints.get(row.pbr) === 2111) bays += tris;
      if (row.pbr && paints.get(row.pbr) === 2113) proxy += tris;
      if (row.instances.length === 93) cargo += tris;
      if (row.pbr && paints.get(row.pbr) === 2112) canvas += tris;
    }
    return { total, bays, cargo, canvas, proxy, wheels };
  }
  try {
    const near = view(1060, 143, 210);
    assert.ok(near.cargo > 20000 && near.bays > 20000);
    const upriver = view(-866, 540, 137);
    assert.equal(upriver.bays, 0);
    assert.ok(upriver.proxy > 0 && upriver.proxy < 3000);
    assert.equal(near.proxy, 0);
    assert.ok(
      upriver.cargo > 0 && upriver.cargo < 5000,
      "preserve the stacks, shed subpixel hardware",
    );
    assert.ok(
      upriver.canvas > 0 && upriver.canvas < near.canvas / 3,
      "keep the silhouettes of the sails",
    );
    assert.ok(upriver.total < 263000);
    const far = view(2580, 343, 267);
    assert.ok(far.wheels > 0 && far.wheels < near.wheels * 0.73);
    assert.deepEqual(view(1060, 143, 210), near);
  } finally {
    city.destroy();
  }
});

test("distant market lights stay on as the hillside stalls unload", () => {
  const { city, meshes, paints } = field();
  try {
    function bulbs(v: number) {
      const p = world(719, 471, v);
      const rows = city.update(p, 19, 1, p, 1);
      const markers = rows.find(
        (r) => r.pbr && paints.get(r.pbr) === 2107 && r.instances.length === 1,
      );
      assert.ok(markers);
      const data = meshes.get(markers.mesh);
      assert.ok(data);
      return { power: markers.instances[0].emissive, indices: data.indices.length };
    }
    const near = bulbs(1374);
    assert.ok(near.power && near.power > 1);
    assert.deepEqual(bulbs(1396), near);
  } finally {
    city.destroy();
  }
});
