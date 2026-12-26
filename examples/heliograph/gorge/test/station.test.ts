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
