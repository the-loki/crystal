import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { world } from "../yard.ts";
import { gap, heightAt } from "./field.ts";

test("the transfer station separates the incline and the crown above the high street", () => {
  const hulls = relicColliders(heightAt);
  for (const y of [350, 503]) assert.equal(gap(hulls, world(788, y, -433)), 0);
  for (let u = 580; u <= 1070; u += 5)
    for (const y of [411, 452]) {
      assert.ok(
        gap(hulls, world(u, y, -434)) >= 35,
        "the former lift has obstructed the upper street",
      );
    }
  for (const z of [-346, -516]) assert.equal(gap(hulls, world(788, 465, z)), 0);
});
test("the incline rails run under a covered platform and stop in a cutting", () => {
  const hulls = relicColliders(heightAt);
  const block = (x: number, y: number, z: number) => gap(hulls, world(x, y, z));
  assert.ok(block(788, 362, -434) > 4.75);
  assert.equal(block(788, 372, -434), 0);
  assert.equal(block(788, 514, -431), 0);
  assert.equal(block(492, 417, -434), 0);
  assert.equal(block(742, 360, -429), 0);
});
