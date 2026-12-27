import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { world } from "../yard.ts";
import { gap, heightAt } from "./field.ts";

test("the split siphon retains two spans, but no hidden obstacle across the river", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [-884, 438, -297],
    [-884, 438, 119],
    [-878, 623, 291],
    [-862, 249, -230],
    [-883, 461, -592],
  ])
    assert.equal(gap(hulls, world(p[0], p[1], p[2])), 0, JSON.stringify(p));
  for (let y = 78; y <= 719; y += 3)
    assert.ok(gap(hulls, world(-884, y, -67)) >= 35, `blocked breach at ${y}`);
});
test("the rising route crosses the siphon without clipping the summit or supports", () => {
  const hulls = relicColliders(heightAt);
  for (let i = 0; i <= 192; i++) {
    const p = world(-765 - i, 529 + i * 0.17, 110 + i * 0.303);
    assert.ok(gap(hulls, p) >= 35, `blocked climb ${i}`);
  }
});
test("the hanging ends of the west mains have solid slopes clear of the fracture", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [-868, 364, -125],
    [-900, 310, 19],
    [-883, 486, -235],
    [-843, 617, 252],
  ])
    assert.ok(gap(hulls, world(p[0], p[1], p[2])) < 4, JSON.stringify(p));
});
