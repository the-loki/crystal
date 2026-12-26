import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import { knee, shank, strider } from "../stride.ts";
import { ergSite } from "../yard.ts";
import { heightAt } from "./dunes.ts";

const [sx, sy, sz] = ergSite;
const ground = (x: number, z: number) => heightAt(x + sx, z + sz) - sy;
function distance(to: Vec3, next: Float32Array) {
  return Math.hypot(to[0] - next[12], to[1] - next[13], to[2] - next[14]);
}

test("the eight-legged carrier follows a whole circuit with grounded stance feet and connected hydraulic joints", () => {
  const ship = strider(ground);
  assert.equal(ship.legs.length, 8);
  let min = Infinity,
    max = -Infinity,
    cycle = 0;
  for (let t = 0; t < 900; t += 0.375) {
    ship.walk(t);
    const m = ship.body.model;
    const x = m[12],
      z = m[14];
    assert.ok(m.every(Number.isFinite));
    assert.ok(x > 9800 && x < 14800 && z > 10800 && z < 14800);
    assert.ok(Math.hypot(x - sx, z - sz) > 684);
    assert.ok(m[13] - heightAt(x, z) > 15);
    let planted = 0,
      high = -Infinity,
      low = Infinity;
    for (const { upper, lower, pad } of ship.legs) {
      const u = upper.model,
        l = lower.model,
        f = pad.model;
      assert.ok(distance(transformPoint(u, [0, knee, 0]), l) < 0.003);
      assert.ok(distance(transformPoint(l, [0, shank, 0]), f) < 0.003);
      const base = heightAt(f[12], f[14]);
      high = Math.max(high, base);
      low = Math.min(low, base);
      const h = f[13] - base;
      if (h < 0.01) planted++;
      min = Math.min(min, h);
      max = Math.max(max, h);
      assert.ok(Math.hypot(u[4], u[5], u[6]) < 1.04);
      assert.ok(Math.hypot(l[4], l[5], l[6]) < 1.07);
    }
    cycle = Math.max(cycle, high - low);
    assert.ok(planted >= 4, `t=${t} planted=${planted}`);
  }
  assert.ok(cycle < 47, String(cycle));
  assert.ok(min > -0.01 && max > 4 && max < 9);
});
test("a planted foot holds a world point until liftoff and returns there after a rewind", () => {
  const ship = strider(ground);
  function foot(t: number) {
    ship.walk(t);
    return ship.legs[0].pad.model.slice();
  }
  const rest = foot(0.143);
  assert.deepEqual(foot(1.49), rest);
  assert.notDeepEqual(foot(2.51), rest);
  assert.deepEqual(foot(-899.857), rest);
  assert.deepEqual(foot(0.143), rest);
});
test("adjacent legs leave space for their spread toes and kneecaps across the fastest turns", () => {
  const ship = strider(ground);
  for (let t = 0; t < 900; t += 0.84375) {
    ship.walk(t);
    for (let i = 0; i < 8; i++) {
      if (i % 4 === 0) continue;
      const a = ship.legs[i - 1],
        b = ship.legs[i];
      assert.ok(
        distance(transformPoint(a.pad.model, [0, 0, 0]), b.pad.model) > 15,
        `Foot collision at ${t}s`,
      );
      assert.ok(
        distance(transformPoint(a.lower.model, [0, 0, 0]), b.lower.model) > 10,
        `Knee collision at ${t}s`,
      );
    }
  }
});
test("the carrier keeps a wide support polygon even with the opposite legs raised", () => {
  const ship = strider(ground);
  for (const t of [0, 8.215, 216.23, 591.379]) {
    ship.walk(t);
    const m = ship.body.model;
    for (const limb of ship.legs) {
      const f = limb.pad.model;
      const span = (f[12] - m[12]) * m[0] + (f[14] - m[14]) * m[2];
      assert.ok(Math.abs(span) > 60);
    }
  }
});
