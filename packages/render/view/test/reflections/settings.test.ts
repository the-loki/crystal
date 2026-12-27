import assert from "node:assert/strict";
import { test } from "node:test";
import { reflectionSettings, reflectionSize } from "@crystal/view/reflections";

test("Reflection hierarchy covers every border texel at odd sizes and accounts for all mips", () => {
  const dims = reflectionSize(513, 273, "half");
  assert.equal(dims.width, 257);
  assert.equal(dims.height, 137);
  assert.equal(dims.levels, 5);
  assert.equal(dims.paddedWidth, 272);
  assert.equal(dims.paddedHeight, 144);
  let mipBytes = 0;
  for (let i = 0; i < 5; i++) mipBytes += 4 * (272 >> i) * (144 >> i);
  assert.equal(dims.pyramidBytes, mipBytes);
  assert.equal(dims.hitBytes, 257 * 137 * 8);
  assert.equal(reflectionSize(513, 273, "full").hitBytes, 513 * 273 * 8);
  assert.equal(reflectionSize(1, 1, "half").width, 1);
  assert.equal(reflectionSize(24, 13, "off").pyramidBytes, 0);
  for (const size of [0, -1, 0.2, Infinity])
    assert.throws(() => reflectionSize(size, 4, "full"), RangeError);
});

test("Reflection parameters bound the work per ray and reject invalid near-surface tolerances", () => {
  assert.equal(reflectionSettings().mode, "half");
  for (const options of [
    { steps: 0 },
    { steps: 2.5 },
    { steps: 513 },
    { distance: -1 },
    { distance: Infinity },
    { thickness: 0 },
    { maxRoughness: 2 },
    { strength: NaN },
    { strength: -1 },
    { edge: 0 },
  ]) {
    assert.throws(() => reflectionSettings(options), RangeError);
  }
});
