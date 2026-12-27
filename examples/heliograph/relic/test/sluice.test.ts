import assert from "node:assert/strict";
import { test } from "node:test";
import { relicColliders } from "../index.ts";
import { world } from "../yard.ts";
import { field, gap, heightAt } from "./field.ts";

test("the tailrace passes below the gate seals and between their working galleries", () => {
  const hulls = relicColliders(heightAt);
  for (const u of [-107, 214]) {
    assert.equal(gap(hulls, world(u, 124, 73)), 0);
  }
  for (const u of [247, 39, -127]) {
    for (const s of [-1, 1]) {
      assert.equal(gap(hulls, world(u, 235, 73 + s * 72)), 0);
      assert.equal(gap(hulls, world(u, 46, 73 + s * 57)), 0);
    }
  }
  for (let u = -238; u <= 402; u += 3) {
    for (const v of [68, 76]) assert.ok(gap(hulls, world(u, 55, v)) > 40);
  }
});
test("the submerged gauge and moving deck have navigable volumes", () => {
  const hulls = relicColliders(heightAt);
  for (const u of [-127, 39, 247]) {
    for (const s of [-1, 1]) assert.equal(gap(hulls, world(u, 25, 73 + 55 * s)), 0);
  }
  assert.equal(gap(hulls, world(65, 204, 73)), 0);
  assert.ok(gap(hulls, world(65, 280, 73)) > 57);
});

test("the two lift signs face opposite approaches and wake at night", () => {
  const { city, paints } = field();
  try {
    const eye = world(621, 391, -76);
    const signs = (darkness: number) => {
      const rows = city.update(eye, 41, 0.41, eye, darkness);
      const sign = rows.find(
        (r) => r.pbr && paints.get(r.pbr) === 2108 && r.instances.length === 2,
      );
      assert.ok(sign);
      return sign.instances.map((item) => ({ x: item.model[0], glow: item.emissive ?? 0 }));
    };
    const [east, west] = signs(0);
    assert.ok(east.x * west.x < 0);
    assert.ok(signs(1)[0].glow > east.glow);
    const hulls = relicColliders(heightAt);
    for (const x of [219, -106]) assert.equal(gap(hulls, world(x, 617, 10)), 0);
  } finally {
    city.destroy();
  }
});
