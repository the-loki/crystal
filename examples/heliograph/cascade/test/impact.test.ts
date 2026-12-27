import assert from "node:assert/strict";
import { test } from "node:test";
import { cliffs, point } from "../falls.ts";
import { plungePool } from "../pool.ts";

test("each touch-down forms a finite raised froth mound fading into the lake plane", () => {
  for (const site of cliffs) {
    for (const jet of site.jets) {
      const { vertices: v, indices } = plungePool(jet);
      assert.ok(indices.length < 7700 && indices.every((i) => i < v.length / 12));
      assert.ok(v.every(Number.isFinite));
      const [x, , z] = point(jet, 0.5, 1);
      let high = 0,
        center = Infinity;
      for (let i = 0; i < v.length; i += 12) {
        const d = Math.hypot(v[i] - x, v[i + 2] - z);
        const edge = 2 * Math.hypot(v[i + 6] - 0.5, v[i + 7] - 0.5);
        assert.ok(v[i + 1] > 0.009 && v[i + 1] < 2);
        if (edge > 1) assert.ok(v[i + 1] < 0.06);
        center = Math.min(center, d);
        high = Math.max(high, v[i + 1]);
        assert.ok(v[i + 4] > 0);
      }
      assert.ok(center < 0.01 && high > 0.38);
    }
  }
});
