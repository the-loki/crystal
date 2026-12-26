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

test("Six mirrored ducted engines keep counter-rotating rotors inside their nacelles", () => {
  const { build, meshes, paints } = inspect();
  const ship = build();
  const at = (time: number) => {
    const row = ship
      .update(eye, time, 1, eye, 0)
      .find((row) => row.pbr && paints.get(row.pbr) === 2003);
    assert.ok(row);
    const v = meshes.get(row.mesh)?.vertices;
    assert.ok(v);
    for (let i = 0; i < v.length; i += 12) assert.ok(Math.hypot(v[i], v[i + 1]) < 22);
    return row.instances.map((item) => item.model.slice());
  };
  const rest = at(2.5),
    running = at(2.6);
  assert.equal(rest.length, 6);
  for (const [i, m] of rest.entries()) {
    assert.notDeepEqual(m, running[i]);
    assert.deepEqual(m.slice(8), running[i].slice(8));
  }
  assert.deepEqual(at(2.5), rest);
  ship.destroy();
});

test("Each moving fan has a free sweep in front of the stationary shaft and behind the intake lip", () => {
  const { build, points } = inspect();
  const ship = build();
  const rows = ship.update(eye, 0, 1, eye, 0);
  let gap = Infinity;
  points(rows, ([x, y, z], id) => {
    if (id !== 2001) return;
    const u = 0.94275466 * (x + 1024) - 0.33348709 * (z - 2680);
    const v = 0.33348709 * (x + 1024) + 0.94275466 * (z - 2680);
    for (const [a, b, c] of [
      [-147, 337, 107],
      [-20, 319, 125],
      [129, 333, 117],
    ]) {
      const radius = Math.hypot(y - b, Math.abs(v) - c);
      if (u > a + 1 && u < a + 15 && radius > 7) gap = Math.min(gap, radius);
    }
  });
  assert.ok(gap > 21.79, `Rotor obstructed at ${gap}m`);
  ship.destroy();
});

test("A continuous load keel and glazed command gondola sit below the pressure envelope", () => {
  const { build, points } = inspect();
  const ship = build();
  let nose = -Infinity,
    deck = Infinity;
  const stations = new Set<number>();
  const airframe = ship.update(eye, 2, 1, eye, 0).filter((b) => b.instances[0].model[13] === 376);
  points(airframe, ([x, y, z], id) => {
    if (id !== 2001) return;
    const u = 0.94275466 * (x + 1024) - 0.33348709 * (z - 2680);
    const v = 0.33348709 * (x + 1024) + 0.94275466 * (z - 2680);
    if (Math.abs(v) > 51 || y > 304) return;
    if (u > 146 && y < 284) nose = Math.max(nose, u);
    if (u > 100 && u < 226) deck = Math.min(deck, y);
    if (u > -160 && u < 110) stations.add(Math.round(u / 25));
  });
  assert.ok(nose > 210 && deck < 268 && deck > 203);
  assert.ok(stations.size >= 11);
  ship.destroy();
});

test("Pallets stay between the four keel rails and their locking frames", () => {
  const { build, paints, points } = inspect();
  const ship = build();
  const cargo = ship
    .update(eye, 12, 1, eye, 0)
    .filter((row) => row.pbr && paints.get(row.pbr) === 2004);
  assert.equal(
    cargo.reduce((v, row) => v + row.instances.length, 0),
    30,
  );
  let low = Infinity,
    high = -Infinity;
  points(cargo, ([x, y, z]) => {
    const u = 0.94275466 * (x + 1024) - 0.33348709 * (z - 2680);
    const v = 0.33348709 * (x + 1024) + 0.94275466 * (z - 2680);
    assert.ok(Math.abs(v) < 34 && u > -157 && u < 101);
    low = Math.min(y, low);
    high = Math.max(high, y);
  });
  assert.ok(low > 238 && high < 283);
  ship.destroy();
});

test("The dorsal service rail follows the hull and its antennae leave the advertised 505 m overflight clear", () => {
  const { build, points } = inspect();
  const ship = build();
  const tips = new Set<number>();
  let top = 0;
  points(ship.update(eye, 11, 1, eye, 0), ([x, y, z], id) => {
    if (id !== 2001) return;
    const u = 0.94275466 * (x + 1024) - 0.33348709 * (z - 2680),
      v = 0.33348709 * (x + 1024) + 0.94275466 * (z - 2680);
    if (Math.abs(v) > 16 || u < -186 || u > 185 || y < 447) return;
    top = Math.max(top, y);
    tips.add(Math.round(u / 38));
  });
  assert.ok(tips.size >= 6);
  assert.ok(top > 456 && top < 489);
  ship.destroy();
});
