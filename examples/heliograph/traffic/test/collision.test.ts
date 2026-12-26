import { strict as assert } from "node:assert";
import { test } from "node:test";
import { Game } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { gearClearance } from "../../craft/landing.ts";
import { landscape } from "../../flight/terrain.ts";
import { trafficColliders, trafficSites } from "../index.ts";
import { heightAt, inspect } from "./field.ts";

const rows = trafficColliders(heightAt);
function clearance([x, y, z]: Vec3, boxes = rows) {
  let best = Infinity;
  for (const { center, size, yaw = 0 } of boxes) {
    const dx = x - center[0],
      dy = y - center[1],
      dz = z - center[2],
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const a = Math.max(0, Math.abs(c * dx - s * dz) - size[0] / 2);
    const b = Math.max(0, Math.abs(dy) - size[1] / 2);
    const d = Math.max(0, Math.abs(s * dx + c * dz) - size[2] / 2);
    best = Math.min(best, a * a + b * b + d * d);
    if (!best) break;
  }
  return Math.sqrt(best);
}
test("Static hulls protect all four stops without blocking the marked approaches", () => {
  assert.ok(rows.length <= 200);
  for (const { center, size, yaw = 0 } of rows) {
    assert.ok([...center, ...size, yaw].every(Number.isFinite));
    assert.ok(size.every((d) => d > 0));
  }
  for (const [id, orbit] of [
    [0, 380],
    [3, 180],
  ] as const) {
    const [x, y, z] = trafficSites[id].position;
    assert.equal(clearance([x, y, z]), 0);
    for (let i = 0; i < 144; i++) {
      const a = (i * Math.PI) / 72;
      assert.ok(clearance([x + orbit * Math.cos(a), y, z + orbit * Math.sin(a)]) > 7);
    }
  }
  for (let z = -4680; z <= -4060; z += 6)
    for (const d of [-42, 0, 42])
      for (const y of [360, 378, 402]) assert.ok(clearance([-2456 + d, y, z]) > 7);
  for (let x = -1324; x < -664; x += 16)
    for (const z of [2560, 2614, 2680, 2746, 2800]) assert.ok(clearance([x, 505, z]) > 7);
});
test("The flight terrain accepts the marked descent and reads the physical deck at 102 m", () => {
  const game = new Game();
  const ground = landscape(game.world, { heightAt, colliders: rows });
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const x = 8224 + Math.cos(a) * 38,
      z = -2016 + Math.sin(a) * 38;
    assert.equal(ground.floor([x, 158, z]), 102);
    assert.ok(ground.accepts({ position: [x, 102 + gearClearance, z], heading: a }));
    assert.equal(ground.sight([x, 109, z], [x, 511, z]), 1);
  }
  assert.ok(!ground.accepts({ position: [-1024, 376, 2680], heading: 0 }));
  ground.dispose();
});
test("Every surveyed structure catches a craft within seven metres of exposed geometry", () => {
  const { build, points } = inspect();
  const group = build();
  for (const { position: eye } of trafficSites) {
    const near = rows.filter((r) => Math.hypot(r.center[0] - eye[0], r.center[2] - eye[2]) < 680);
    const seen = new Set<number>();
    points(group.update(eye, 11, 1, eye, 0), ([x, y, z], id) => {
      if (
        id === 2013 ||
        id === 2014 ||
        Math.abs(x - eye[0]) > 512 ||
        Math.abs(z - eye[2]) > 512 ||
        y < heightAt(x, z)
      )
        return;
      const key = Math.round(x) * 1e9 + Math.round(y) * 1e5 + Math.round(z);
      if (seen.has(key)) return;
      seen.add(key);
      const caught = clearance([x, y, z], near) < 7;
      assert.ok(caught, `Uncovered part ${id} at ${x},${y},${z}`);
    });
  }
  group.destroy();
});
