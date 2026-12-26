import assert from "node:assert/strict";
import { test } from "node:test";
import { fillEffect } from "../src/index.ts";

test("Seeded environmental and impact effects are finite, non-silent and loop without a jump", () => {
  const presets = ["wind", "wave", "motor", "impact"] as const;
  const all = new Set<number>();
  for (const kind of presets) {
    const make = (seed: number) => {
      const data = new Float32Array(24000);
      fillEffect(data, 48000, kind, seed);
      return data;
    };
    const samples = make(17);
    assert.deepEqual(samples, make(17));
    assert.notDeepEqual(samples, make(19));
    assert.equal(samples[0], 0);
    assert.equal(samples.at(-1), 0);
    assert.ok(samples.every((sample) => Math.abs(sample) <= 1));
    const power = samples.reduce((sum, v) => sum + v * v, 0) / samples.length;
    assert.ok(power > 0.00001 && power < 0.25);
    all.add(power);
  }
  assert.equal(all.size, presets.length);
  assert.throws(() => fillEffect(new Float32Array(2400), 0, "wind", 10));
});
