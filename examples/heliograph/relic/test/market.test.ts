import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { allowsDebris, world } from "../placement.ts";
import { gap, heightAt } from "./field.ts";

test("the old portico carries a continuous stepped street across the gully", () => {
  const hulls = relicColliders(heightAt);
  const route = [
    [530, 288],
    [618, 252],
    [894, 252],
    [948, 225],
    [993, 225],
  ];
  for (let i = 1; i < route.length; i++) {
    const [x, y] = route[i - 1],
      [end, top] = route[i];
    for (let u = x; u <= end; u++) {
      const elevation = y + ((top - y) * (u - x)) / (end - x);
      assert.equal(gap(hulls, world(u, elevation - 3, -175)), 0, "stair break at " + u);
      const [a, , b] = world(u, 0, -160);
      assert.equal(allowsDebris(a, b, 5), false);
    }
  }
});

test("the vault extends to the hillside and leaves an opening under the market", () => {
  const hulls = relicColliders(heightAt);
  for (const u of [618, 664, 894]) {
    const [x, , z] = world(u, 0, -175);
    for (let y = heightAt(x, z); y <= 241; y += 3) assert.equal(gap(hulls, world(u, y, -175)), 0);
  }
  for (let v = -201; v <= -133; v++) {
    const p = world(641, 179, v);
    assert.ok(gap(hulls, p) > 14);
    assert.ok(179 - heightAt(p[0], p[2]) > 14);
  }
});

test("the lower tenements have a stair up to the main street", () => {
  const hulls = relicColliders(heightAt);
  for (let v = -213; v <= -187; v++) {
    const y = 241 + ((v + 213) * 11) / 26;
    assert.equal(gap(hulls, world(639, y - 2, v)), 0);
  }
});

test("pier footings sink under the outer lip of the escarpment", () => {
  const hulls = relicColliders(heightAt);
  for (const x of [618, 664, 710, 756, 802, 848, 894]) {
    for (const u of [x - 7, x + 7]) {
      const [a, , b] = world(u, 0, -159);
      assert.equal(gap(hulls, [a, heightAt(a, b) - 1, b]), 0, "unsupported footing at " + u);
    }
  }
});
