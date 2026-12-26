import { strict as assert } from "node:assert";
import { test } from "node:test";
import { eye, heightAt, inspect } from "./field.ts";

test("The cable hoist lifts its load from the shore without passing through the keel", () => {
  const { build, paints, points } = inspect();
  const station = build();
  function interval(time: number) {
    let low = Infinity,
      high = -Infinity;
    const lift = station
      .update(eye, time, 1, eye, 0)
      .filter((r) => r.pbr && paints.get(r.pbr) === 2005);
    points(lift, ([x, y, z]) => {
      assert.ok(heightAt(x, z) < y);
      low = Math.min(low, y);
      high = Math.max(y, high);
    });
    assert.ok(high - low > 28 && high < 246 && low > 20);
    return low;
  }
  const positions = Array.from({ length: 60 }, (_, i) => interval(i));
  assert.ok(Math.max(...positions) - Math.min(...positions) > 153);
  assert.equal(interval(8), positions[8]);
  station.destroy();
});
