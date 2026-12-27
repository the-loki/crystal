import { strict as assert } from "node:assert";
import { test } from "node:test";
import { assertDistinctFaces } from "../../test/faces.ts";
import { eye, heightAt, inspect } from "./field.ts";

test("Airships and loading towers keep contrasting cladding clear of their frames", () => {
  const { build, meshes } = inspect();
  const station = build();
  try {
    station.update(eye, 1, 0, eye, 0);
    for (const mesh of meshes.values()) assertDistinctFaces(mesh, 0.1);
  } finally {
    station.destroy();
  }
});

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

test("Windgate keeps a two-way approach clear while its overhead transfer crosses the span", () => {
  const { build, points, paints } = inspect();
  const terminal = build();
  const gate = [-2456, 378, -4416] as const;
  let lo = Infinity,
    hi = -Infinity,
    top = 0;
  const towers = new Set<number>();
  for (const time of [0, 12, 27, 42, 59]) {
    const rows = terminal.update(gate, time, 1, gate, 0);
    const shuttle = rows.find((r) => r.pbr && paints.get(r.pbr) === 2007);
    assert.ok(shuttle);
    const cx = shuttle.instances[0].model[12];
    lo = Math.min(lo, cx);
    hi = Math.max(hi, cx);
    points(rows, ([x, y, z], id) => {
      const u = x + 2456,
        v = z + 4416;
      if (Math.abs(u) > 237 || Math.abs(v) > 228 || id > 2007) return;
      if (y > 444) towers.add(Math.sign(u));
      if (Math.abs(u) < 54) assert.ok(y < 344 || y > 416);
      top = Math.max(y, top);
    });
  }
  assert.ok(lo < -2480 && hi > -2432);
  assert.ok(top > 472 && top < 536 && towers.size >= 2);
  terminal.destroy();
});

test("Windgate's turbine pairs spin in opposite directions and stay outside the approach", () => {
  const { build, points, paints } = inspect();
  const station = build();
  const gate = [-2456, 378, -4416] as const;
  function at(t: number) {
    const fans = station
      .update(gate, t, 1, gate, 0)
      .filter((r) => r.pbr && paints.get(r.pbr) === 2008);
    const models = fans.flatMap((r) => r.instances.map((i) => i.model.slice()));
    assert.equal(models.length, 2);
    points(fans, ([x, y, z]) => {
      assert.ok(Math.abs(x + 2456) > 104);
      assert.ok(Math.abs(z + 4416) > 13 && y > 287);
    });
    return models.map((m) => Math.atan2(m[1], m[0]));
  }
  const a = at(0),
    b = at(0.01);
  assert.ok((b[0] - a[0]) * (b[1] - a[1]) < 0);
  station.destroy();
});

test("Eastport has a raised circular deck and leaves a clear 100 m descent column", () => {
  const { build, points } = inspect();
  const traffic = build();
  const port = [8224, 158, -2016] as const;
  let pad = -Infinity,
    highest = 0,
    samples = 0;
  const quadrants = new Set<number>();
  points(traffic.update(port, 5, 1, port, 0), ([x, y, z]) => {
    const u = x - port[0],
      v = z - port[2];
    const r = Math.hypot(u, v);
    if (r > 206) return;
    highest = Math.max(highest, y);
    if (r < 50) pad = Math.max(pad, y);
    if (y >= 96 && y <= 107 && r > 52 && r < 55) {
      samples++;
      quadrants.add(Math.sign(u) + 2 * Math.sign(v));
    }
  });
  assert.ok(pad > 95 && pad < 108 && highest > 163);
  assert.ok(samples > 104 && quadrants.size >= 4);
  traffic.destroy();
});

test("The east transfer arm clears the landing and its rail reaches a loaded barge on water", () => {
  const { build, points, paints } = inspect();
  const traffic = build();
  const port = [8224, 158, -2016] as const;
  let reach = 0,
    wet = 0,
    nearest = Infinity,
    lo = Infinity,
    hi = -Infinity;
  for (const t of [0, 6, 15, 27, 32, 40, 51]) {
    const rows = traffic.update(port, t, 1, port, 0);
    const load = rows.find((r) => r.pbr && paints.get(r.pbr) === 2010);
    assert.ok(load);
    hi = Math.max(hi, load.instances[0].model[14]);
    lo = Math.min(lo, load.instances[0].model[14]);
    points(rows, ([x, y, z], id) => {
      const u = x - 8224,
        v = z + 2016;
      if (Math.abs(u) > 200 || v > 465 || v < -135 || id < 2006 || id > 2011) return;
      if (y > 108) nearest = Math.min(nearest, Math.hypot(u, v));
      reach = Math.max(v, reach);
      if (v > 334 && y < 3 && heightAt(x, z) < -1.6) wet++;
    });
  }
  assert.ok(nearest > 54 && wet > 128 && reach > 380);
  assert.ok(hi - lo > 74);
  traffic.destroy();
});

test("The southern weather buoy swings with the wind but leaves its 180 m circuit unobstructed", () => {
  const { build, points, paints } = inspect();
  const freight = build();
  const site = [5872, 155, 7224] as const;
  const orbit = (t: number) => {
    const rows = freight
      .update(site, t, 1, site, 0)
      .filter((r) => r.pbr && paints.get(r.pbr) === 2012);
    const model = rows[0]?.instances[0].model.slice();
    assert.ok(model);
    let ceiling = 0,
      low = Infinity,
      wide = 0;
    points(rows, ([x, y, z]) => {
      ceiling = Math.max(ceiling, y);
      low = Math.min(low, y);
      wide = Math.max(wide, Math.hypot(x - site[0], z - site[2]));
    });
    assert.ok(ceiling > 201 && ceiling < 237 && low < 132 && low > 90 && wide > 39 && wide < 64);
    return model;
  };
  const a = orbit(3);
  assert.notDeepEqual(orbit(11), a);
  assert.deepEqual(orbit(3), a);
  freight.destroy();
});
