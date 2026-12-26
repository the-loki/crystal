import assert from "node:assert/strict";
import { test } from "node:test";
import { camera, transformPoint } from "@crystal/geometry";
import { display } from "../festival.ts";
import { home } from "../play.ts";

test("The night display fits both overview cameras and one draw per view across the loop", () => {
  for (const aspect of [390 / 844, 1, 16 / 9]) {
    const fovY = Math.max(0.699, Math.min(1.15, 0.928 / aspect));
    const { viewProjection } = camera({ aspect, fovY, position: home.eye, target: home.look });
    const shells = (t: number) => display(t, aspect, fovY);
    assert.deepEqual(shells(0), []);
    const peak = shells(2.6);
    assert.ok(peak.filter((s) => s.age > 0).length >= 3);
    assert.deepEqual(shells(2.6), peak);
    for (let tick = 90; tick < 1000; tick++) {
      const current = shells(tick / 60);
      assert.ok(current.length > 0 && current.length <= 8);
      for (const shell of current) {
        const [x, y, z] = transformPoint(viewProjection, shell.origin);
        assert.ok(Math.abs(x) < 1 && y > 0 && y < 1 && z > 0 && z < 1);
      }
    }
  }
});
