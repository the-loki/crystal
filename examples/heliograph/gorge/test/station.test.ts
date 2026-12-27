import { strict as assert } from "node:assert";
import { test } from "node:test";
import { gorgeSite } from "../index.ts";
import { heightAt, inspect } from "./field.ts";

test("The cliff weather platform provides a flat survey target above a continuous rock footing", () => {
  const { build, points } = inspect();
  const span = build();
  const [sx, sy, sz] = gorgeSite;
  assert.ok(Math.hypot(sx + 7839.71, sy - 502, sz - 5886.5) < 0.02);
  assert.ok(sy - heightAt(sx, sz) > 140);
  for (const active of [0, 1]) {
    let peak = 0,
      bed = 0,
      roof = 0;
    points(span.update(gorgeSite, 5, active, gorgeSite), ([x, y, z]) => {
      const radius = Math.hypot(x - sx, z - sz);
      if (radius < 17) peak = Math.max(peak, y);
      if (radius < 32 && y <= heightAt(x, z)) bed++;
      if (radius <= 38 && Math.abs(y - sy) < 0.02) roof++;
      if (radius < 42) assert.ok(y <= sy + 0.01);
    });
    assert.equal(peak, sy);
    assert.ok(bed > 4);
    assert.ok(roof >= 8);
  }
  span.destroy();
});

test("Sixteen recessed wind sensors open in pairs, staying outside the landing cylinder", () => {
  const { build, points, paints } = inspect();
  const span = build();
  const [sx, sy, sz] = gorgeSite;
  function sample(active: number) {
    const rows = span
      .update(gorgeSite, 10, active, gorgeSite)
      .filter((row) => row.pbr && paints.get(row.pbr) === 1704);
    const matrices = rows.flatMap((row) => row.instances.map((i) => i.model.slice()));
    let max = -Infinity;
    points(rows, ([x, y, z]) => {
      assert.ok(y > 466.65, "Folded vane hits the footbridge roof");
      if (y > sy) assert.ok(Math.hypot(x - sx, z - sz) > 42);
      max = Math.max(y, max);
    });
    return { max, matrices };
  }
  const stowed = sample(0),
    partial = sample(0.49),
    open = sample(1);
  assert.equal(stowed.matrices.length, 16);
  assert.ok(stowed.max < 504 && open.max > 515);
  const unchanged = partial.matrices.filter((m, i) =>
    m.every((v, j) => v === stowed.matrices[i][j]),
  ).length;
  assert.ok(unchanged >= 2 && unchanged <= 10);
  assert.deepEqual(sample(0), stowed);
  span.destroy();
});

test("The range antenna swivels to the nearby aircraft, independently of chase-camera position", () => {
  const { build, paints } = inspect();
  const span = build();
  function bearing(x: number, z: number, active = 1) {
    const craft: [number, number, number] = [x, 586, z];
    const rows = span.update(gorgeSite, 11, active, craft);
    const array = rows.find((row) => row.pbr && paints.get(row.pbr) === 1705);
    assert.ok(array);
    const m = array.instances[0].model.slice();
    const delta = [x - m[12], 586 - m[13], z - m[14]],
      length = Math.hypot(...delta);
    const aim = (delta[0] * m[8] + delta[1] * m[9] + delta[2] * m[10]) / length;
    return { m, aim };
  }
  const near = bearing(-7610, 5740);
  assert.ok(near.aim > 0.998);
  assert.ok(bearing(-8350, 6000).aim > 0.998);
  assert.notDeepEqual(bearing(-7610, 5740, 0).m, near.m);
  assert.deepEqual(bearing(-7610, 5740).m, near.m);
  assert.ok(bearing(8000, -8000).m.every(Number.isFinite));
  span.destroy();
});

test("Crossing the rear bearing while acquiring a target never snaps the antenna half a turn", () => {
  const { build, paints } = inspect();
  const span = build();
  const [x, y, z] = [-7844.673, 495, 5740.9];
  const direction = (heading: number) => {
    const rows = span.update(gorgeSite, 0, 0.515, [
      x + 408 * Math.sin(heading),
      y + 92,
      z + 408 * Math.cos(heading),
    ]);
    const dish = rows.find((row) => row.pbr && paints.get(row.pbr) === 1705);
    assert.ok(dish);
    return dish.instances[0].model.slice(8, 11);
  };
  let before = direction(0);
  for (let i = 1; i <= 360; i++) {
    const next = direction((i * Math.PI) / 180);
    assert.ok(Math.hypot(...next.map((k, j) => k - before[j])) < 0.028);
    before = next;
  }
  span.destroy();
});

test("The service apron links both survey towers to the north abutment on the upper rock shelf", () => {
  const { build, points } = inspect();
  const span = build();
  let linked = 0;
  const bins = new Set<number>();
  points(span.update(gorgeSite, 0, 0, gorgeSite), ([x, y, z]) => {
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (u < -535 && u > -692 && v < -133 && v > -195 && y > 387 && y < 428)
      bins.add(Math.round((u + 685) / 25));
    if (u < -682 && u > -743 && v < -76 && v > -166 && y > 374 && y < 439) linked++;
  });
  assert.ok(linked > 72);
  assert.ok(bins.size >= 5);
  span.destroy();
});

test("Service machinery sits on the terrace with all reservoirs and top vents clear of the rock", () => {
  const { build, points } = inspect();
  const span = build();
  let count = 0;
  points(span.update(gorgeSite, 3, 1, gorgeSite), ([x, y, z]) => {
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (u < -519 && v < -201 && y > 389 && y < 418) {
      count++;
      assert.ok(y > heightAt(x, z) + 0.1, `Equipment embedded in rock at (${u}, ${v})`);
    }
  });
  assert.ok(count > 160);
  span.destroy();
});

test("Canyon task lights fade outside the valley and take their state from the current scan", () => {
  const span = inspect().build();
  function light(x: number, active: number) {
    span.update([x, 550, 6010], 14, active, gorgeSite);
    return structuredClone(span.lights());
  }
  const low = light(-7900, 0),
    high = light(-7900, 1);
  assert.ok(high.length >= 16 && high.length <= 24);
  for (const p of high)
    assert.ok(
      [...p.position, ...p.color, p.radius, p.intensity].every(Number.isFinite) &&
        p.intensity > 0 &&
        p.radius > 0,
    );
  assert.ok(
    high.some(
      ({ position: [x, y, z] }) => Math.hypot(x - gorgeSite[0], y - 502, z - gorgeSite[2]) < 40,
    ),
  );
  const power = (lit: typeof low) => lit.reduce((v, p) => v + p.intensity, 0);
  assert.ok(power(high) > power(low) * 2);
  assert.equal(light(1800, 1).length, 0);
  assert.deepEqual(light(-7900, 1), high);
  span.destroy();
});

test("The amber obstruction chain turns cyan only behind the calibration sweep", () => {
  const { build, paints, points } = inspect();
  const span = build();
  const marker = (active: number) => {
    const row = span
      .update(gorgeSite, 11, active, gorgeSite)
      .find((row) => row.pbr && paints.get(row.pbr) === 1707);
    assert.ok(row);
    let left = -Infinity,
      right = Infinity;
    points([row], ([x, y, z]) => {
      const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
      left = Math.max(left, u);
      right = Math.min(right, u);
      assert.ok(y > 475);
    });
    assert.ok(left > 641 && right < -641);
    return row.instances[0].parameter;
  };
  for (const progress of [0, 0.482, 1, 0]) assert.equal(marker(progress), progress);
  span.destroy();
});
