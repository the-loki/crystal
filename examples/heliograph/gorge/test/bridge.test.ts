import { strict as assert } from "node:assert";
import { test } from "node:test";
import { eye, heightAt, inspect } from "./field.ts";

test("A suspended high crossing spans all three arms without narrowing the river", () => {
  const { build, points } = inspect();
  const span = build();
  const peaks = [0, 0];
  const foundations = [0, 0];
  let west = Infinity,
    east = -Infinity;
  points(span.update(eye, 0, 0, eye), ([x, y, z]) => {
    const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
    const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
    if (Math.abs(v) > 53) return;
    const side = Number(u > 0);
    if (y > 444 && y < 485) {
      west = Math.min(west, u);
      east = Math.max(east, u);
    }
    if (Math.abs(u) < 232) assert.ok(y > 399);
    if (Math.abs(Math.abs(u) - 480) < 52) {
      peaks[side] = Math.max(peaks[side], y);
      if (y < heightAt(x, z)) foundations[side]++;
    }
    if (Math.abs(v) < 12 && Math.abs(u) < 735) assert.ok(y < 502 || y > 594);
  });
  assert.ok(peaks.every((y) => y > 676 && y < 832));
  assert.ok(foundations.every((n) => n > 16));
  assert.ok(west < -749 && east > 749);
  span.destroy();
});

test("Mountain views release local detail, including a failed partial construction", () => {
  for (const limit of [1, Infinity]) {
    const { build, meshes, paints } = inspect(limit);
    if (limit === 1) assert.throws(build, /mesh limit/);
    else {
      const span = build();
      const rows = span.update(eye, 2, 1, eye);
      assert.ok(rows.length > 1);
      assert.equal(span.update([12000, 120, 12501], 22, 1, eye).length, 0);
      span.destroy();
      span.destroy();
      assert.equal(rows.length, 0);
      assert.throws(() => span.update(eye, 2, 1, eye), /released/);
    }
    assert.equal(meshes.size + paints.size, 0);
  }
});
