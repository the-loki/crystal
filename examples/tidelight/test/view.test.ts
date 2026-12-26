import assert from "node:assert/strict";
import { test } from "node:test";
import { viewport } from "../view.ts";

test("Touchable targets stay in view and project back to the same swim coordinates", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [800, 360],
    [320, 640],
  ]) {
    const view = viewport(width, height);
    for (const goal of [
      { x: 0, y: 0 },
      { x: 355, y: 140 },
      { x: 1080, y: 600 },
    ]) {
      const p = view.project(goal);
      assert.ok(p.x > 24 && p.x < width - 24 && p.y > 54 && p.y < height - 44);
      const q = view.aim(p);
      assert.ok(Math.hypot(q.x - goal.x, q.y - goal.y) < 1e-8);
    }
    assert.deepEqual(view.axes(1, 0), width < height ? { x: 0, y: 1 } : { x: 1, y: 0 });
  }
});
