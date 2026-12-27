import assert from "node:assert/strict";
import { test } from "node:test";
import { motionSettings, motionSize } from "@crystal/view/motion";
import { exposure } from "../../src/motion/settings.ts";

test("default shutter is conservative, bounded and symmetric around the displayed instant", () => {
  const defaults = motionSettings();
  assert.equal(defaults.mode, "half");
  assert.ok(defaults.shutter > 0 && defaults.shutter <= 0.4);
  assert.equal(defaults.samples % 2, 1);
  assert.equal(exposure(defaults, 1 / 60), defaults.shutter / 2);
  assert.equal(exposure(defaults, 1 / 30) * 2, exposure(defaults, 1 / 60));
  assert.equal(exposure(defaults, 1 / 120), defaults.shutter);
  assert.equal(exposure({ ...defaults, targetFps: 0 }, 1 / 30), defaults.shutter / 2);
  assert.equal(exposure(defaults, 0), 0);
  assert.equal(exposure(defaults, 1), 0);
  for (const options of [
    { maxRadius: 0 },
    { maxRadius: 17 },
    { targetFps: -1 },
    { samples: 4 },
    { samples: 8 },
    { samples: 7.2 },
    { samples: 51 },
    { shutter: -1 },
    { shutter: 1.1 },
    { targetFps: Infinity },
  ])
    assert.throws(() => motionSettings(options), RangeError);
});

test("odd display sizes and lower-resolution vectors are charged separately", () => {
  const half = motionSize(513, 275, 257, 138, "half");
  assert.equal(half.width, 257);
  assert.equal(half.height, 138);
  assert.equal(half.layerBytes, 257 * 138 * 8);
  assert.equal(half.tileBytes, 17 * 9 * 8);
  assert.equal(motionSize(513, 275, 257, 138, "full").layerBytes, 513 * 275 * 8);
  const off = motionSize(2560, 1440, 1280, 720, "off");
  assert.equal(off.tileBytes + off.layerBytes + off.uniformBytes, 0);
  for (const n of [0, -1, NaN, 65536, 1.3])
    assert.throws(() => motionSize(n, 32, 1, 1, "half"), RangeError);
});
