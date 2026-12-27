import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeIrradiance, sampleIrradiance } from "@crystal/lights/baked/volume";
import { grid, indirect } from "../lighting.ts";
import { itinerary } from "../survey/route.ts";

test("Every receiver and the two airport volumes bake distinct directional light inside a bounded atlas", () => {
  const regions = indirect();
  assert.equal(regions.length, new Set(regions.map((r) => r.id)).size);
  assert.ok(regions.length <= 12);
  let bytes = 0;
  for (const r of regions) {
    const brick = bakeIrradiance({ ...r, grid });
    bytes += brick.pixels.byteLength;
    assert.ok(brick.pixels.every(Number.isFinite), r.id);
    const at = itinerary.find((x) => x.key === r.id)?.target ?? [
      (r.min[0] + r.max[0]) * 0.5,
      (r.min[1] + r.max[1]) * 0.5,
      (r.min[2] + r.max[2]) * 0.5,
    ];
    const base = sampleIrradiance(brick, at, [0, -1, 0]);
    const top = sampleIrradiance(brick, at, [0, 1, 0]);
    assert.ok(Math.max(...base) > 0.025 && Math.max(...base) < 4, `${r.id}: ${base}`);
    assert.notDeepEqual(base, top);
    if (r.id === "hangar") assert.ok(top[2] > top[0] && base[0] > base[2]);
    if (r.id === "river") assert.ok(base[2] > base[0]);
  }
  assert.ok(bytes < 1024 ** 2);
  for (const site of itinerary) assert.ok(regions.some((r) => r.id === site.key));
});
