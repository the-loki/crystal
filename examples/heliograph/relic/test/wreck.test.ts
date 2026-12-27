import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { world } from "../yard.ts";
import { gap, heightAt } from "./field.ts";

test("the fractured carrier is solid from keel to wheelhouse and leaves the channel clear", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [992, 24, 211],
    [1021, 72, 213],
    [1128, 29, 214],
    [1297, 14, 218],
    [1423, 14, 232],
  ]) {
    assert.equal(gap(hulls, world(p[0], p[1], p[2])), 0, JSON.stringify(p));
  }
  for (let u = 895; u <= 1480; u += 4) {
    const p = world(u, 56, 106);
    assert.ok(gap(hulls, p) >= 35, `shore crossing blocked at ${u}`);
    assert.ok(p[1] - heightAt(p[0], p[2]) >= 35);
  }
  assert.ok(gap(hulls, world(1198, 33, 216)) > 12);
});
test("the aerial and the broken luffing jib collide above their separate decks", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [1005, 115, 200],
    [1409, 63, 238],
    [1368, 81, 235],
  ])
    assert.ok(gap(hulls, world(p[0], p[1], p[2])) < 6, JSON.stringify(p));
});
