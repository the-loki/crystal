import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { world } from "../alignment.ts";
import { gorgeColliders, gorgeSite } from "../index.ts";
import { eye, heightAt, inspect } from "./field.ts";

const rows = gorgeColliders();
function clearance([x, y, z]: Vec3) {
  let nearest = Infinity;
  for (const { center, size, yaw = 0 } of rows) {
    const u = x - center[0],
      v = z - center[2],
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const gap = (q: number, i: number) => Math.max(0, Math.abs(q) - size[i] * 0.5);
    nearest = Math.min(
      nearest,
      Math.hypot(gap(c * u - s * v, 0), gap(y - center[1], 1), gap(c * v + s * u, 2)),
    );
  }
  return nearest;
}
test("The full crossing fits under the hull budget without intruding on the survey approach", () => {
  assert.ok(rows.length < 200);
  for (const { center, size, yaw = 0 } of rows) {
    assert.ok([...center, ...size, yaw].every(Number.isFinite));
    assert.ok(size.every((v) => v > 0));
  }
  assert.equal(clearance(gorgeSite), 0);
  for (let y = 510; y < 785; y += 9)
    for (const u of [-17, 0, 17])
      for (const v of [-17, 0, 17]) assert.ok(clearance(world(-480 + u, y, -174 + v)) > 7);
});
test("Both the river and elevated flight lanes accommodate seven metres of hull clearance", () => {
  for (let u = -689; u < 693; u += 8)
    for (const y of [509, 549, 573])
      for (const v of [-10, 0, 10]) {
        const p = world(u, y, v);
        assert.ok(p[1] - heightAt(p[0], p[2]) > 7);
        assert.ok(clearance(p) > 7);
      }
  for (let z = 5916; z < 6990; z += 8) {
    const x = -7797 + Math.max(0, 6233 - z) * 0.53 - Math.max(0, z - 6500) * 0.121;
    for (const y of [188, 329])
      for (const side of [-10, 10]) {
        assert.ok(heightAt(x + side, z) < y - 7, `terrain at ${x},${z}`);
        assert.ok(clearance([x + side, y, z]) > 7);
      }
  }
});
test("Main towers, suspended cables, cabins, cliff works, portals and overpasses intercept aircraft", () => {
  for (const [x, y, z] of [
    [0, 540, 30],
    [314, 590, -30],
    [690, 504, 32],
    [500, 519, 44],
    [-479, 640, -31],
    [-479, 682, 31],
    [-331, 481, 18],
    [732, 470, -14],
    [816, 491, 19],
    [-699, 423, -21],
    [893, 507, -32],
    [-515, 378, -87],
    [-513, 372, -216],
    [-609, 398, -278],
    [-529, 418, 103],
    [0, 405, 127],
    [474, 405, 127],
    [-588, 397, -142],
    [-611, 519, -238],
    [-546, 400, -300],
    [-480, 462, -81],
    [-480, 377, -174],
  ]) {
    assert.ok(clearance(world(x, y, z)) < 5, `missed ${x},${y},${z}`);
  }
});

test("The seven metre craft cannot enter exposed utility housings or moving inspection cars", () => {
  const { build, points } = inspect();
  const span = build();
  const close = span.update(eye, 0, 1, eye);
  // Group by metre to avoid repeatedly sweeping the same bolts and seam vertices.
  const seen = new Set<number>();
  for (const [i, row] of close.entries()) {
    points([row], ([x, y, z]) => {
      if (y < heightAt(x, z)) return;
      const key = Math.round(x) * 1e8 + Math.round(y) * 1e4 + Math.round(z);
      if (seen.has(key)) return;
      seen.add(key);
      assert.ok(clearance([x, y, z]) < 7, `uncovered batch ${i} at (${x},${y},${z})`);
    });
  }
  span.destroy();
});
