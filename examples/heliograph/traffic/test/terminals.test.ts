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

test("Shore cargo and dispatch sit on opposite sides of the lift and clear its path", () => {
  const { build, points } = inspect();
  const terminal = build();
  let office = 0,
    stack = 0,
    closest = Infinity;
  points(terminal.update(eye, 0, 1, eye, 0), ([x, y, z], id) => {
    if (id !== 2006) return;
    const u = 0.94275466 * (x + 1024) - 0.33348709 * (z - 2680),
      v = 0.33348709 * (x + 1024) + 0.94275466 * (z - 2680);
    if (Math.abs(u) > 240 || Math.abs(v) > 160) return;
    if (u < -80) office = Math.max(y, office);
    if (u > 20) stack = Math.max(y, stack);
    closest = Math.min(closest, Math.max(Math.abs(u + 28) - 36, Math.abs(v) - 42));
  });
  assert.ok(office > 71 && stack > 41);
  assert.ok(closest > 2);
  terminal.destroy();
});
