import assert from "node:assert/strict";
import { test } from "node:test";
import { createPhysics } from "@crystal/physics";
import {
  courseLength,
  distanceToRoad,
  halfWidth,
  laneWidth,
  road,
  roadBodies,
  station,
  trackPosition,
} from "../road.ts";

test("distance, signed lane and banking agree across crests and bends", () => {
  let ascent = 0,
    descent = 0,
    turning = 0;
  for (let d = -90; d < courseLength + 145; d += 1.13) {
    const a = road(d),
      b = road(d + 1);
    ascent += Math.max(b.y - a.y, 0);
    descent += Math.max(a.y - b.y, 0);
    turning += Math.abs(b.yaw - a.yaw);
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 1) < 0.001);
    assert.ok(Math.abs(a.grade) < 0.105 && Math.abs(b.grade - a.grade) < 0.004);
    assert.ok(Math.abs(a.bank) < 0.125 && Math.abs(b.bank - a.bank) < 0.004);
    assert.ok(Math.abs(a.bend) < 1 / 148);
    for (const offset of [-halfWidth, 0, laneWidth]) {
      const p = trackPosition(d, offset, 2);
      assert.ok(Math.abs(station(p) - d) < 0.002, `station mismatch at ${d}`);
      assert.ok(Math.abs(distanceToRoad(p, d) - offset) < 0.001);
      assert.ok(Math.abs(p[1] - a.y - a.bank * offset - 2) < 1e-4);
    }
  }
  assert.ok(ascent > 13 && descent > 45 && turning > 3);
});
test("the continuous Jolt ribbon supports wheels and both guard rails along its full length", async () => {
  const solver = await createPhysics({ bodies: roadBodies(1001, 1002) });
  try {
    for (let d = -42.5; d < courseLength + 100; d += 8.35) {
      const a = road(d);
      for (const lane of [-5.5, 0, 5.5]) {
        const hit = solver.raycast(trackPosition(d, lane, 1.5), [0, -3, 0]);
        assert.equal(hit?.id, 1001, `missing deck at ${d} ${lane}`);
        assert.ok(hit.normal[1] > 0.96);
        assert.ok(Math.abs(hit.fraction - 0.5) < 0.005);
      }
      for (const sign of [-1, 1]) {
        const hit = solver.raycast(trackPosition(d, sign * (halfWidth - 1), 0.58), [
          2 * sign * Math.cos(a.yaw),
          0,
          -2 * sign * Math.sin(a.yaw),
        ]);
        assert.equal(hit?.id, 1002, `missing barrier at ${d}`);
        assert.ok(Math.abs(hit.fraction - 0.5) < 0.01);
      }
    }
  } finally {
    solver.dispose();
  }
});
