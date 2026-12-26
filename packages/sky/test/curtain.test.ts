import assert from "node:assert/strict";
import { test } from "node:test";
import { auroraSettings, auroraSize } from "@crystal/sky/aurora";

test("The upper atmosphere has bounded memory and validates steps, extent and drift before building pipelines", () => {
  for (const w of [1, 257, 65536, Infinity, NaN]) assert.throws(() => auroraSize(w), RangeError);
  for (const b of [
    { heading: Infinity },
    { speed: -0.001 },
    { steps: 9.5 },
    { steps: 110 },
    { offset: 800 },
  ])
    assert.throws(() => auroraSettings(b), RangeError);
  const bytes = auroraSize(2048);
  assert.equal(bytes.height, 512);
  assert.ok(bytes.vram <= 16 * 1024 ** 2 && bytes.ram <= 256);
  assert.equal(auroraSettings({ speed: 0 }).speed, 0);
});
