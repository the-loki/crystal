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
