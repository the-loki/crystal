import assert from "node:assert/strict";
import { test } from "node:test";
import { world } from "../placement.ts";
import { field } from "./field.ts";

test("display tables face the walkway without crossing the seaward channel", () => {
  const { city, meshes, paints } = field();
  try {
    const p = world(728, 254.7, -171.8);
    let shopfronts = 0;
    for (const row of city.update(p, 19, 1, p, 0)) {
      if (!row.pbr || paints.get(row.pbr) !== 2115) continue;
      const v = meshes.get(row.mesh)?.vertices;
      assert.ok(v);
      let stocked = false;
      for (let i = 0; i < v.length; i += 12) {
        const y = v[i + 1],
          z = v[i + 2];
        if (y > 1 && y < 2.3 && z > 4.81) stocked = true;
        assert.ok(z < 6.14);
      }
      assert.ok(stocked, "vacant counter");
      shopfronts += row.instances.length;
    }
    assert.equal(shopfronts, 13);
  } finally {
    city.destroy();
  }
});

test("small gutter grilles do not consume one box per drain slot", () => {
  const { city, meshes, paints } = field();
  try {
    const p = world(741, 255, -172);
    const street = city.update(p, 19, 1, p, 0).find((r) => r.pbr && paints.get(r.pbr) === 2114);
    assert.ok(street);
    const mesh = meshes.get(street.mesh);
    assert.ok(mesh);
    assert.ok(mesh.indices.length / 3 < 6000);
  } finally {
    city.destroy();
  }
});
