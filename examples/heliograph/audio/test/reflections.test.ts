import assert from "node:assert/strict";
import { test } from "node:test";
import { reflections } from "../reflections.ts";
import { beds } from "../textures.ts";

test("Wide, low-frequency beds keep their mono fold-down and spatial width within the original byte budget", () => {
  for (const clip of ["plunge", "sluice", "traction", "gust", "arcade"] as const) {
    const input = beds[clip]();
    const left = new Float32Array(input.length / 2),
      right = new Float32Array(left.length);
    reflections(input, left, right);
    assert.equal(left.byteLength + right.byteLength, input.byteLength);
    let a = 0,
      b = 0,
      c = 0,
      total = 0,
      peak = 0;
    for (let i = 0; i < left.length; i++) {
      a += left[i] ** 2;
      b += right[i] ** 2;
      c += left[i] * right[i];
      total += input[i * 2] ** 2 + input[i * 2 + 1] ** 2;
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    const correlation = c / Math.sqrt(a * b);
    assert.ok(correlation > 0.44 && correlation < 0.842, JSON.stringify({ clip, correlation }));
    assert.ok(Math.abs(a / b - 1) < 0.14 && peak <= 0.96);
    assert.ok((a + b) / total > 0.28 && (a + b) / total < 0.6);
  }
});
