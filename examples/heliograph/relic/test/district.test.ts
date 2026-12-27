import assert from "node:assert/strict";
import { test } from "node:test";
import { relicSites } from "../index.ts";
import { field } from "./field.ts";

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
