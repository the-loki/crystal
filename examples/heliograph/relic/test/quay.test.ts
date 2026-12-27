import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { relicColliders } from "../index.ts";
import { world } from "../yard.ts";
import { field, gap, heightAt } from "./field.ts";

test("the ship unloader spans the two hulls without closing the shore approach", () => {
  const hulls = relicColliders(heightAt);
  for (const p of [
    [956, 28, 291],
    [1443, 25, 306],
    [1196, 164, 162],
    [1198, 215, 278],
    [1165, 76, 273],
    [1205, 95, 218],
  ])
    assert.ok(gap(hulls, world(p[0], p[1], p[2])) < 5, JSON.stringify(p));
  for (let x = 920; x < 1500; x += 4)
    for (const y of [56, 89])
      assert.ok(gap(hulls, world(x, y, 106)) >= 35, `obstructed river at ${x}, ${y}`);
});
test("the two stepped wharf shelves stand above the sloping bank", () => {
  const hulls = relicColliders(heightAt);
  for (let u = 968; u <= 1124; u += 4) {
    for (const [v, y] of [
      [271, 61],
      [303, 88],
      [348, 130],
    ]) {
      const p = world(u, y, v);
      assert.ok(p[1] - heightAt(p[0], p[2]) > 1);
      assert.equal(gap(hulls, p), 0, `missing shelf at ${u}, ${v}`);
    }
  }
});
test("prop wash moves the suspended grab around its own suspension point", () => {
  const { city, paints } = field();
  try {
    const p = world(1200, 103, 218);
    const pose = (u: number, t: number) => {
      const row = city
        .update(p, t, 0.68, world(u, 103, 218), 0.2)
        .find((r) => r.pbr && paints.get(r.pbr) === 2110);
      assert.ok(row);
      const model = row.instances[0].model;
      const pivot = transformPoint(model, [1200, 146, 218]);
      assert.ok(Math.hypot(...pivot.map((n, i) => n - world(1200, 146, 218)[i])) < 0.02);
      return Array.from(model);
    };
    const active = pose(1200, 3);
    assert.notDeepEqual(active, pose(400, 3));
    assert.notDeepEqual(active, pose(1200, 10));
    assert.deepEqual(active, pose(1200, 3));
  } finally {
    city.destroy();
  }
});
