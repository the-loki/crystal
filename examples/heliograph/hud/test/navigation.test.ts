import assert from "node:assert/strict";
import { test } from "node:test";
import { camera, type Vec3 } from "@crystal/geometry";
import { cueLine } from "../fieldwork.ts";
import { viewport } from "../layout.ts";
import { azimuth, chrono, locator, rangeText } from "../navigation.ts";

test("A fix on the camera axis is centred, and an off-screen or rearward fix still points to the correct turn", () => {
  for (const [w, h] of [
    [2560, 1440],
    [320, 602],
    [850, 399],
    [2160, 1024],
    [2240, 1920],
  ]) {
    const v = viewport(w, h, w < 1000);
    const { viewProjection: m } = camera({
      position: [50, 105, 5],
      target: [50, 105, -1],
      aspect: w / h,
      fovY: Math.PI * 0.5,
    });
    const at = (point: Vec3) => locator(v, m, point);
    const a = at([50, 105, -110]);
    assert.ok(a.visible && Math.abs(a.x - v.w / 2) < 0.002 && Math.abs(a.y - v.h / 2) < 0.002);
    const b = at([50, 145, -95]);
    assert.ok(b.visible && Math.abs(b.y - v.h * 0.3) < 0.002);
    for (const z of [-2, 5, 500]) {
      const l = at([-600, 105, z]),
        r = at([600, 105, z]);
      assert.ok(!l.visible && !r.visible && l.x < v.w * 0.3 && r.x > v.w * 0.7);
      assert.ok(
        Math.abs(l.rotation + Math.PI * 0.5) < 0.001 &&
          Math.abs(r.rotation - Math.PI * 0.5) < 0.001,
      );
    }
    for (const target of [
      [50, 105, 50],
      [50, 105, 5],
      [300, 5, 300],
      [-300, 505, -300],
      [50, -1000, 5],
    ] as Vec3[]) {
      const t = at(target);
      assert.ok(Number.isFinite(t.rotation + t.x + t.y));
      assert.ok(t.x >= 24 && t.x <= v.w - 24 && t.y >= 70 && t.y <= v.h - 80);
    }
  }
});
test("Instruments cross north, 60 s and 1000 m without a rollover to 360, 00:60 or 1000 M", () => {
  assert.equal(azimuth(-Math.PI / 2), "270");
  assert.equal(azimuth(-0.005), "000");
  assert.equal(azimuth(3 * Math.PI), "180");
  assert.equal(rangeText(999.8), "1.00 KM");
  assert.equal(rangeText(996.8), "997 M");
  assert.equal(rangeText(20011), "20.0 KM");
  assert.equal(chrono(3599), "00:59");
  assert.equal(chrono(9000), "02:30");
});

test("Every advanced assignment gives a usable action for keyboard and touch pilots", () => {
  const tasks = [
    { id: "transect", cue: "boost", along: 11, remaining: 979, across: 0 },
    { id: "spillway", cue: "brake", along: 1240, stop: 1412, brakeIn: -112, across: 1 },
    { id: "convoy", cue: "left", turn: -0.23, subject: [1, 2, 3] },
    { id: "prism", cue: "descend", turn: 0, level: 95, rest: 117, samples: 1 },
  ] as const;
  for (const [i, info] of tasks.entries()) {
    const line = cueLine(info, false);
    assert.ok(line.action.includes(["SHIFT", "S", "A", "Q"][i]));
    const touch = cueLine(info, true);
    assert.ok(!/[a-z]/i.test(touch.action));
    assert.ok(touch.action.length <= 9);
    assert.ok(touch.value.length <= 13);
  }
  assert.equal(cueLine(tasks[2], false).value, "13°");
  assert.equal(cueLine(tasks[3], true).value, "2/3  95 M");
});
