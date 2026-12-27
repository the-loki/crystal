import assert from "node:assert/strict";
import { test } from "node:test";
import { cascadeColliders, cascadeSurfaceWGSL } from "../cascade/index.ts";
import { ergColliders, ergSite, ergSurfaceWGSL } from "../erg/index.ts";
import { railColliders, railSurfaceWGSL } from "../rail/index.ts";
import { relicColliders, relicSurfaceWGSL } from "../relic/index.ts";
import { world } from "../relic/placement.ts";
import { stationHulls, stationMaterials } from "../stations.ts";
import { itinerary } from "../survey/route.ts";
import { allowsRock } from "../terrain/rocks.ts";
import { trafficColliders, trafficSurfaceWGSL } from "../traffic/index.ts";
import { heightAt } from "../traffic/test/field.ts";

const districts = [
  ["shipping lanes", trafficColliders, trafficSurfaceWGSL],
  ["waterfall", cascadeColliders, cascadeSurfaceWGSL],
  ["railway", railColliders, railSurfaceWGSL],
  ["floodgate", relicColliders, relicSurfaceWGSL],
] as const;

for (const [site, colliders, surface] of districts)
  test(`The ${site} has one hull per obstacle in the flight scene and shares its material pass`, () => {
    const freight = colliders(heightAt);
    assert.ok(freight.length > 0);
    const hulls = stationHulls(heightAt);
    const counter = new Map<string, number>();
    for (const h of hulls) {
      const id = JSON.stringify(h);
      counter.set(id, (counter.get(id) ?? 0) + 1);
    }
    for (const row of freight)
      assert.equal(counter.get(JSON.stringify(row)), 1, JSON.stringify(row));
    assert.equal(stationMaterials.filter((m) => m === surface).length, 1);
  });
test("Boulders and coastal trees leave the dry dock and the sluice approaches clear", () => {
  for (const [u, v] of [
    [1010, 238],
    [46, 97],
    [706, 442],
  ]) {
    const [x, , z] = world(u, 0, v);
    assert.equal(allowsRock(x, z, 5), false);
  }
});

test("Rocks and palms leave waterfall streams and terraced salt pools clear", () => {
  assert.equal(allowsRock(-10840, 7816, 2), false);
  assert.equal(allowsRock(2496, 2880, 2), false);
});

test("The aeolian fleet landing deck occupies the second contact and its hulls reach the physics worker", () => {
  assert.deepEqual(ergSite, itinerary[1].target);
  const rows = new Set(stationHulls(heightAt).map((row) => JSON.stringify(row)));
  for (const hull of ergColliders())
    assert.ok(rows.has(JSON.stringify(hull)), JSON.stringify(hull));
  assert.equal(stationMaterials.filter((m) => m === ergSurfaceWGSL).length, 1);
});
