import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { transferLine } from "../conveyor.ts";
import { district } from "../district.ts";
import { diggers } from "../excavator.ts";
import { quarryColliders, quarryHeight, quarrySite } from "../index.ts";
import { course } from "../road.ts";

const [cx, cy, cz] = quarrySite;
const bodies = quarryColliders();
function inside([x, y, z]: Vec3) {
  return bodies.some(({ center, size, yaw = 0 }) => {
    const dx = x - center[0],
      dz = z - center[2];
    return (
      Math.abs(y - center[1]) <= size[1] / 2 &&
      Math.abs(Math.cos(yaw) * dx - Math.sin(yaw) * dz) <= size[0] / 2 &&
      Math.abs(Math.sin(yaw) * dx + Math.cos(yaw) * dz) <= size[2] / 2
    );
  });
}

test("the quarry uses finite static hulls with no duplicate coordinates and never boxes in the scan target", () => {
  assert.ok(bodies.length > 80 && bodies.length <= 200);
  assert.equal(new Set(bodies.map((b) => b.center.join())).size, bodies.length);
  for (const { center, size, yaw = 0 } of bodies) {
    assert.ok(
      center.every(Number.isFinite) &&
        size.every((n) => Number.isFinite(n) && n > 0) &&
        Number.isFinite(yaw),
    );
    assert.ok(Math.hypot(center[0] - cx, center[2] - cz) < 2800);
  }
  for (let y = 0; y <= 380; y += 8)
    for (const x of [-24, 0, 24])
      for (const z of [-24, 0, 24]) assert.ok(!inside([cx + x, cy + y, cz + z]));
});

test("the haul road, underpasses and gantries admit the aircraft in both directions", () => {
  const path = course();
  for (const { x, z, dx, dz, lane } of path) {
    for (const side of [-1, 1]) {
      const px = cx + x + dz * side * lane,
        pz = cz + z - dx * side * lane;
      const y = quarryHeight(px, pz);
      for (const wing of [-5.88, 0, 5.88])
        assert.ok(!inside([px + wing * dz, y + 9.4, pz - wing * dx]), [x, z, wing].join());
    }
  }
});

test("the silhouettes of the wheels, processing halls and conveyor structure stop a direct flight through them", () => {
  for (const [x, z, yaw, k] of diggers) {
    const y = quarryHeight(cx + x, cz + z);
    assert.ok(inside([cx + x, y + 26 * k, cz + z]));
    assert.ok(
      inside([cx + x + 252 * k * Math.cos(yaw), y + 65 * k, cz + z - 252 * k * Math.sin(yaw)]),
    );
    assert.ok(
      !inside([cx + x + 119 * k * Math.cos(yaw), y + 25 * k, cz + z - 119 * k * Math.sin(yaw)]),
    );
  }
  for (const [x, z, , h] of Object.values(district).flat())
    assert.ok(inside([cx + x, 365 + h * 0.7, cz + z]));
  for (let i = 1; i < transferLine.length; i++) {
    const [x, y, z] = transferLine[i - 1],
      [u, h, v] = transferLine[i];
    for (const t of [0.03, 0.27, 0.52, 0.9]) {
      const px = cx + x + (u - x) * t,
        pz = cz + z + (v - z) * t;
      assert.ok(inside([px, y + (h - y) * t, pz]));
    }
  }
});
