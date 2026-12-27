import assert from "node:assert/strict";
import { test } from "node:test";
import { exposureSettings, frameFactors } from "../src/exposure-settings.ts";

test("metering accepts full percentiles and fixed gain but rejects collapsed or unsafe ranges", () => {
  const fixed = exposureSettings({ min: 2, max: 2, low: 0, high: 1 });
  assert.deepEqual(fixed, {
    min: 2,
    max: 2,
    low: 0,
    high: 1,
    gray: 0.18,
    brighten: 1,
    darken: 0.25,
  });
  for (const controls of [
    { min: 0 },
    { max: Infinity },
    { min: 2, max: 1 },
    { min: 1e-40 },
    { max: 1e30 },
    { gray: 0 },
    { gray: 1.2 },
    { low: -1 },
    { high: 1.1 },
    { low: 0.3, high: 0.3 },
    { low: 0.3, high: 0.3000000001 },
    { low: NaN },
    { brighten: 0 },
    { darken: -1 },
  ])
    assert.throws(() => exposureSettings(controls), RangeError);
});

test("paused and locked frames have zero response and invalid frame data fails before encoding", () => {
  const value = exposureSettings({});
  const factors = (dt: number, locked = false) => frameFactors(value, { dt }, locked);
  assert.deepEqual(factors(0), [0, 0]);
  assert.deepEqual(factors(10, true), [0, 0]);
  assert.deepEqual(factors(1e9), [1, 1]);
  for (const frame of [
    { dt: -1 },
    { dt: Infinity },
    { preExposure: 0 },
    { preExposure: 1e-40 },
    { preExposure: NaN },
  ])
    assert.throws(() => frameFactors(value, frame, false), RangeError);
});

test("increasing and decreasing gain converge over elapsed time independently of refresh rate", () => {
  const options = exposureSettings({ brighten: 1.2, darken: 0.4 });
  for (const hz of [24, 30, 60, 120, 144]) {
    const [up, down] = frameFactors(options, { dt: 1 / hz }, false);
    assert.ok(Math.abs((1 - up) ** hz - Math.exp(-1 / 1.2)) < 1e-10);
    assert.ok(Math.abs((1 - down) ** hz - Math.exp(-1 / 0.4)) < 1e-10);
  }
});
