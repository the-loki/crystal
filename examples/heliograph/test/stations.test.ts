import assert from "node:assert/strict";
import { test } from "node:test";
import { ergColliders, ergSite, ergSurfaceWGSL } from "../erg/index.ts";
import { stationHulls, stationMaterials } from "../stations.ts";
import { itinerary } from "../survey/route.ts";
import { trafficColliders, trafficSurfaceWGSL } from "../traffic/index.ts";
import { heightAt } from "../traffic/test/field.ts";

test("All physical freight sites have one hull per obstacle in the flight scene and share its material pass", () => {
  const freight = trafficColliders(heightAt);
  const hulls = stationHulls(heightAt);
  const counter = new Map<string, number>();
  for (const h of hulls) {
    const id = JSON.stringify(h);
    counter.set(id, (counter.get(id) ?? 0) + 1);
  }
  for (const row of freight) assert.equal(counter.get(JSON.stringify(row)), 1, JSON.stringify(row));
  assert.equal(stationMaterials.filter((m) => m === trafficSurfaceWGSL).length, 1);
});
test("The aeolian fleet landing deck occupies the second contact and its hulls reach the physics worker", () => {
  assert.deepEqual(ergSite, itinerary[1].target);
  const rows = new Set(stationHulls(heightAt).map((row) => JSON.stringify(row)));
  for (const hull of ergColliders())
    assert.ok(rows.has(JSON.stringify(hull)), JSON.stringify(hull));
  assert.equal(stationMaterials.filter((m) => m === ergSurfaceWGSL).length, 1);
});
