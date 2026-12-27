import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeIrradiance, sampleIrradiance } from "@crystal/lights/baked/volume";
import { arcadeLight } from "../../saltline/bounce.ts";
import { templeLight } from "../../veilward/bounce.ts";

test("vaults and open courts bake reflected light in locally sloped rooms", () => {
  for (const region of [...arcadeLight(), ...templeLight()]) {
    const brick = bakeIrradiance({ ...region, grid: [6, 4, 6] });
    const [x, y, z] = region.min.map((v, i) => (v + region.max[i]) / 2);
    const light = sampleIrradiance(brick, [x, y, z], [0, 1, 0]);
    assert.ok(
      light.every((v) => Number.isFinite(v) && v > 0.01 && v < 2),
      region.id,
    );
    assert.ok(region.fade > 0);
  }
});
