import assert from "node:assert/strict";
import { test } from "node:test";
import { canopyPoint, contour } from "../loom.ts";

test("the pleated main sail follows each transverse rib with no fabric running through the stay", () => {
  for (const sign of [-1, 1])
    for (let i = 0; i <= 10; i++)
      for (let j = 0; j <= 24; j++) {
        const u = j / 24;
        const stay = contour(sign, 0.322 + 0.424 * u, 0.038 + 0.0927 * i);
        const panel = canopyPoint(sign, 0.322, 0.746, u, i / 10);
        assert.ok(Math.hypot(...panel.map((p, k) => p - stay[k])) < 0.001);
      }
  const span = canopyPoint(1, 0.322, 0.746, 0.5, 0.45);
  const ref = contour(1, 0.534, 0.038 + 0.927 * 0.45);
  assert.ok(ref[2] - span[2] > 0.74);
});
