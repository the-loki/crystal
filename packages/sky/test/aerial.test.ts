import assert from "node:assert/strict";
import test from "node:test";
import { aerialSettings, aerialSize } from "@crystal/sky/aerial";

test("aerial quality has an independent traversal cap", () => {
  assert.deepEqual(aerialSettings(), { mode: "full", steps: 56 });
  assert.deepEqual(aerialSettings({ mode: "full", steps: 96 }), { mode: "full", steps: 96 });
  for (const steps of [3, 12.5, 97, NaN, Infinity]) {
    assert.throws(() => aerialSettings({ steps }), RangeError);
  }
});

test("aerial allocation tracks only the extra rays and camera parameters", () => {
  assert.deepEqual(aerialSize(2560, 1440, "full"), {
    width: 2560,
    height: 1440,
    layerBytes: 0,
    uniformBytes: 80,
  });
  assert.deepEqual(aerialSize(2559, 1439, "half"), {
    width: 1280,
    height: 720,
    layerBytes: 7372800,
    uniformBytes: 80,
  });
  assert.deepEqual(aerialSize(2560, 1440, "off"), {
    width: 0,
    height: 0,
    layerBytes: 0,
    uniformBytes: 0,
  });
  for (const width of [-1, 0, 1.5, NaN, Infinity])
    assert.throws(() => aerialSize(width, 32, "half"), RangeError);
});
