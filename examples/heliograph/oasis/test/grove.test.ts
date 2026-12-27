import assert from "node:assert/strict";
import { test } from "node:test";
import { heightAt } from "../../cascade/test/terrain.ts";
import { groves, palmHulls } from "../grove.ts";
import { oasisColliders } from "../index.ts";
import { createWetland, lakes } from "../placement.ts";

test("groves follow the fresh wetland fringe with room to bank over open water", () => {
  const wet = createWetland(heightAt);
  try {
    const row = groves(wet);
    const sites = new Set<number>();
    assert.deepEqual(row, groves(wet));
    assert.ok(row.length >= 425 && row.length < 1220, `${row.length} palms`);
    let tallest = 0,
      stocky = 0,
      lean = 0;
    for (let i = 0; i < row.length; i++) {
      const { x, y, z, size, lake, bend } = row[i];
      const rise = y - lakes[lake].level;
      assert.equal(wet.levelAt(x, z), 0);
      assert.ok(Math.abs(heightAt(x, z) - y) < 0.01 && rise > 0.17 && rise < 10.5);
      for (let j = 0; j < i; j++) assert.ok((x - row[j].x) ** 2 + (z - row[j].z) ** 2 > 2.85 ** 2);
      const a = x - 4912,
        b = z - 11104;
      const t = Math.max(0, Math.min(1, (824 * a - 632 * b) / (824 ** 2 + 632 ** 2)));
      assert.ok(Math.hypot(a - 824 * t, b + 632 * t) > 25 + 0.51 * size);
      sites.add(lake);
      if (size > 16) tallest++;
      if (size < 8) stocky++;
      if (Math.abs(bend) > 0.13) lean++;
    }
    assert.deepEqual([...sites].sort(), [0, 2, 5]);
    assert.ok(tallest > 23 && stocky > 47 && lean > 59, `${tallest}/${stocky}/${lean}`);
  } finally {
    wet.destroy();
  }
});

test("upright and leaning trunks use narrow, sparse hulls while foliage stays passable", () => {
  const wet = createWetland(heightAt);
  try {
    const row = palmHulls(wet);
    assert.ok(row.length > 200 && row.length < 970, `${row.length} static palm colliders`);
    for (const {
      size: [w, h, d],
      center: [x, y, z],
    } of row) {
      assert.ok(w < 3.3 && d < 1.32 && h >= 2.4);
      assert.ok(y - heightAt(x, z) < 15);
    }
    const all = oasisColliders(wet);
    assert.ok(all.length > row.length + 100);
  } finally {
    wet.destroy();
  }
  const barren = createWetland(() => 246);
  try {
    assert.deepEqual(groves(barren), []);
  } finally {
    barren.destroy();
  }
});
