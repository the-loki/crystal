import assert from "node:assert/strict";
import { test } from "node:test";
import { kinds } from "../fringe.ts";
import { clump } from "../rushes.ts";

test("seedheads, grass and salt bushes retain a rooted silhouette in all three tiers", () => {
  let bytes = 0;
  for (const kind of kinds) {
    const levels = [];
    for (const lod of [0, 1, 2] as const) {
      const { vertices: v, indices: i } = clump(kind, lod);
      assert.ok(v.every(Number.isFinite) && i.every((j) => j < v.length / 12));
      assert.deepEqual(v, clump(kind, lod).vertices);
      bytes += v.byteLength + i.byteLength;
      let top = 0,
        foot = 0,
        r = 0;
      const colors = new Set<number>();
      for (let j = 0; j < v.length; j += 12) {
        top = Math.max(top, v[j + 1]);
        foot = Math.min(foot, v[j + 1]);
        r = Math.max(r, Math.hypot(v[j], v[j + 2]));
        assert.ok(Math.abs(Math.hypot(v[j + 3], v[j + 4], v[j + 5]) - 1) < 0.001);
        colors.add(Math.round(v[j + 11] * 10));
      }
      assert.ok(
        top > 0.53 && top < 1.62 && foot < -0.13 && r > 0.26 && r < 0.926,
        `${kind} ${lod} bounds ${r} ${foot} ${top}`,
      );
      levels.push([i.length / 3, top, r]);
      if (!lod) assert.ok(colors.size >= 3, `${kind} pigments ${[...colors]}`);
    }
    assert.ok(
      levels[0][0] >= 520 && levels[0][0] <= 2700 && levels[1][0] <= 365 && levels[2][0] <= 54,
      `${kind} ${JSON.stringify(levels)}`,
    );
    for (const [, top, r] of levels)
      assert.ok(
        Math.abs(top - levels[0][1]) < 0.39 && Math.abs(r - levels[0][2]) < 0.29,
        `${kind} ${JSON.stringify(levels)}`,
      );
  }
  assert.ok(bytes < 1580000, `cover mesh ${bytes}`);
});

test("tapered cattails have intact caps and the grass canopy hides its substrate close up", () => {
  const { vertices: v } = clump("reed", 0);
  let caps = 0,
    bark = 0;
  for (let i = 0; i < v.length; i += 12) {
    if (Math.round(v[i + 11] * 10) !== 5) continue;
    bark++;
    if (v[i + 7] === 1 || v[i + 7] === 0) caps++;
  }
  assert.ok(bark > 60 && caps >= 30);
  assert.ok(clump("meadow", 0).indices.length / 3 > 2010);
  assert.ok(clump("scrub", 0).indices.length / 3 > 1530);
});

test("meadow blades arc from the foot through the fold to the tip", () => {
  const { vertices: v } = clump("meadow", 0);
  const rows = new Set<number>();
  for (let i = 0; i < v.length; i += 12) if (Math.round(10 * v[i + 11]) === 2) rows.add(v[i + 7]);
  assert.ok(rows.size > 3);
});

test("medium grass reads as separate tapering blades and preserves broad meadow coverage", () => {
  const v = clump("meadow", 1).vertices;
  let tips = 0;
  for (let i = 0; i < v.length; i += 12)
    if (v[i + 7] === 1 && Math.round(v[i + 11] * 10) === 2) tips++;
  assert.ok(tips > 204, `${tips} blades`);
});
