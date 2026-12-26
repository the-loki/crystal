import { strict as assert } from "node:assert";
import { test } from "node:test";
import { trafficSites } from "../index.ts";
import { eye, heightAt, inspect } from "./field.ts";

test("Four fixed freight stops sit on the surveyed route, clear of the dune basin", () => {
  assert.deepEqual(
    trafficSites.map((s) => s.id),
    ["leviathan", "windgate", "eastport", "beacon"],
  );
  for (const {
    position: [x, y, z],
  } of trafficSites) {
    assert.ok(y > heightAt(x, z) + 100);
    assert.ok(x < 9500 || z < 10000);
  }
});

test("The rigid carrier spans over half a kilometre but leaves the 380 m orbit clear", () => {
  const { build, points } = inspect();
  const ship = build();
  const range = [Infinity, -Infinity],
    rings = new Set<number>();
  let ceiling = 0,
    hull = 0;
  points(ship.update(eye, 10, 1, eye, 0), ([x, y, z], id) => {
    if (id !== 2000) return;
    const dx = x + 1024,
      dz = z - 2680;
    const u = 0.9427546655 * dx - 0.3334870921 * dz;
    range[0] = Math.min(range[0], u);
    range[1] = Math.max(range[1], u);
    ceiling = Math.max(ceiling, y);
    hull = Math.max(hull, Math.hypot(dx, dz));
    rings.add(Math.round(u));
  });
  assert.ok(range[0] < -261 && range[1] > 259);
  assert.ok(hull < 331);
  assert.ok(ceiling > 430 && ceiling < 505);
  assert.ok(rings.size > 70);
  ship.destroy();
});

test("Freight resources are owned once and returned on partial construction failure or unload", () => {
  for (const limit of [1, Infinity]) {
    const { build, meshes, paints } = inspect(limit);
    if (limit !== Infinity) assert.throws(build, /mesh limit/);
    else {
      const ship = build();
      const rows = ship.update(eye, 11, 0, eye, 0);
      assert.ok(rows.length > 1);
      ship.destroy();
      ship.destroy();
      assert.equal(rows.length, 0);
      assert.throws(() => ship.update(eye, 11, 0, eye, 0), /released/);
    }
    assert.equal(meshes.size + paints.size, 0);
  }
});

test("The diverging rudders leave a symmetric stabilizer span and aircraft clearance above the flight deck", () => {
  const { build, points } = inspect();
  const ship = build();
  const wings = new Set<number>(),
    tips = new Set<number>();
  let highest = 0,
    outer = 0;
  points(ship.update(eye, 5, 0, eye, 0), ([x, y, z]) => {
    const dx = x + 1024,
      dz = z - 2680;
    const u = 0.94275466 * dx - 0.33348709 * dz,
      v = 0.33348709 * dx + 0.94275466 * dz;
    if (u > -145 || u < -341 || Math.abs(v) > 244) return;
    if (y > 475) tips.add(Math.sign(v));
    if (Math.abs(v) > 121 && y > 366 && y < 413) wings.add(Math.sign(v));
    highest = Math.max(highest, y);
    outer = Math.max(outer, Math.hypot(dx, dz));
  });
  assert.equal(tips.size, 2);
  assert.equal(wings.size, 2);
  assert.ok(highest < 497 && outer < 340);
  ship.destroy();
});
