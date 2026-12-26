import assert from "node:assert/strict";
import { test } from "node:test";
import { arcContains, confine, deltaYaw } from "../path.ts";

test("entry, span and both courts meet without trapping movement along the centerline", () => {
  for (let z = -30; z <= 71; z += 0.1) {
    const p = { x: 0, z };
    confine(p, 0.42);
    assert.ok(Math.abs(p.x) < 1e-10 && Math.abs(p.z - z) < 1e-9, `centerline at ${z}`);
  }
});
test("all movement stays over walkable stone and remains stable at the parapet", () => {
  for (const radius of [0.42, 0.49, 1.35]) {
    for (let x = -24; x <= 24; x += 0.81)
      for (let z = -40; z <= 84; z += 0.44) {
        const p = { x, z };
        confine(p, radius);
        const near = Math.hypot(p.x, p.z) <= 16 - radius + 0.001;
        const far = Math.hypot(p.x, p.z - 54) <= 20 - radius + 0.001;
        const track = Math.abs(p.x) <= 6 - radius && p.z >= -32 + radius && p.z <= 39 - radius;
        assert.ok(near || far || track, JSON.stringify(p));
        const settled = { ...p };
        confine(p, radius);
        assert.ok(
          Math.hypot(p.x - settled.x, p.z - settled.z) < 0.0001,
          `unstable ${JSON.stringify(p)}`,
        );
      }
  }
});
test("attack cones respect facing, edge radius and the wrap at the back of the court", () => {
  const a = { x: 0, z: 3, yaw: 0 };
  assert.ok(arcContains(a, { x: 0, z: 5.6 }, 2.35, 0.92, 0.42));
  assert.ok(!arcContains(a, { x: 0, z: 2 }, 2.35, 0.92, 0.42));
  assert.ok(!arcContains(a, { x: 0, z: 6 }, 2.35, 0.92, 0.42));
  assert.ok(arcContains({ ...a, yaw: -Math.PI + 0.03 }, { x: 0.2, z: 1 }, 2.35, 0.92, 0.42));
  assert.ok(Math.abs(deltaYaw(3.13, -3.13) - 0.0231853) < 1e-5);
});
