import assert from "node:assert/strict";
import { test } from "node:test";
import { createRail, railSites } from "../index.ts";
import { workshop } from "./mesh.ts";
import { heightAt } from "./relief.ts";

test("The airport and far desert submit no railway detail and the main survey crossing stays below budget", () => {
  const g = workshop();
  const rail = createRail(g.renderer, heightAt);
  try {
    assert.ok(rail.inspect().bytes < 13 * 1024 * 1024);
    for (const eye of [
      [2048, 516, 8480],
      [15028, 779, -13076],
    ] as const) {
      assert.deepEqual(rail.update(eye, 53, 1), []);
      assert.equal(rail.inspect().instances, 0);
      assert.equal(rail.inspect().triangles, 0);
      assert.equal(rail.lights().length, 0);
    }
    rail.update([0, 540, 0], 126, 0);
    const remote = rail.inspect();
    assert.ok(
      remote.triangles > 1000 && remote.triangles < 42000 && remote.batches < 19,
      JSON.stringify(remote),
    );
    rail.update([-3476, 554, -6349], 306.6, 0);
    const pass = rail.inspect();
    assert.ok(pass.triangles < 195000, JSON.stringify(pass));
    for (const [i, site] of railSites.entries()) {
      const [x, y, z] = site.position;
      for (const dx of [-315, -147, 0, 92, 214, 322]) {
        rail.update([x + dx, y + 6, z - 9], i ? 221 : 54, 1);
        const near = rail.inspect();
        assert.ok(
          near.triangles < 350000 && near.instances < 1200 && near.batches < 68,
          JSON.stringify({ near, x, dx }),
        );
      }
    }
  } finally {
    rail.destroy();
  }
});
