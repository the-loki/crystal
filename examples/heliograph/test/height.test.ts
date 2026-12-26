import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeRelief, encodeRelief } from "../terrain/codec.ts";
import { samplePosition, side, spacing } from "../terrain/layout.ts";

test("height blocks preserve tidal flats, steep cliff transitions and both edges of each scanline", () => {
  const heights = Float32Array.from(
    { length: 121 },
    (_, i) => [3615, -32, -5.42, 0, 0.003, 31.994, 32, 51, 1366.2][(i * 59) % 9],
  );
  const bytes = encodeRelief(heights, 11);
  assert.equal(bytes.length, 242);
  const values = decodeRelief(bytes, 11);
  for (const [i, h] of heights.entries())
    assert.ok(Math.abs(h - values[i]) <= (h < 32 ? 1 / 256 : 1 / 32));
  for (const bad of [NaN, -32.1, 3616])
    assert.throws(() => encodeRelief(new Float32Array([bad]), 1), RangeError);
  assert.throws(() => decodeRelief(bytes.subarray(1), 11), RangeError);
  assert.throws(() => decodeRelief(bytes, 12), RangeError);
});

test("the playable square remains on regular eight metre samples with a continuous horizon margin", () => {
  const center = (side - 1) / 2;
  assert.equal(samplePosition(center), 0);
  for (let i = 0; i <= 2048; i++) {
    assert.equal(samplePosition(center + i), spacing * i);
    assert.equal(samplePosition(center - i), 0 - spacing * i);
  }
  assert.equal(samplePosition(0), -82432);
  assert.equal(samplePosition(side - 1), 82432);
});
