import assert from "node:assert/strict";
import test from "node:test";
import { environment, pack, parameterBytes, type SkyOptions } from "../src/settings.ts";

const base = {
  sunDirection: [0.14, 0.22, -1],
  sunRadius: 0.038,
  moonRadius: 0.04,
} as const;

function lighting(options: SkyOptions) {
  const data = new Float32Array(parameterBytes / 4);
  pack(data, { ...base, ...options });
  return environment(data);
}

test("a solar transit dims the same direct light on ingress and egress", () => {
  const clear = lighting({});
  const beam = (progress: number) =>
    lighting({ eclipse: { progress, inclination: 0.22 } }).sunColor[0];
  assert.ok(clear.sunColor[0] > 1);
  for (const phase of [0, 0.12, 0.23, 0.36, 0.45, 0.5]) {
    assert.ok(Math.abs(beam(phase) - beam(1 - phase)) < 0.0001);
  }
  assert.equal(beam(0), clear.sunColor[0]);
  assert.ok(beam(0.18) > beam(0.33) && beam(0.33) > beam(0.46));
  const total = lighting({ eclipse: { progress: 0.5 } });
  assert.deepEqual(total.sunColor, [0, 0, 0]);
  assert.ok(total.ambient[2] > 0 && total.ambient[2] < clear.ambient[2] * 0.3);
  assert.deepEqual(total.sunDirection, clear.sunDirection);
});

test("manual overlap supports total, annular and disjoint discs", () => {
  const aligned = { eclipse: true, moonDirection: base.sunDirection };
  const clear = lighting({});
  assert.deepEqual(lighting(aligned).sunColor, [0, 0, 0]);
  const annular = lighting({ ...aligned, moonRadius: base.sunRadius / 2 });
  assert.ok(Math.abs(annular.sunColor[0] / clear.sunColor[0] - 0.75) < 0.0001);
  assert.deepEqual(lighting({ eclipse: true, moonDirection: [0, 1, 0] }).sunColor, clear.sunColor);
  assert.deepEqual(lighting({ moonDirection: base.sunDirection }).sunColor, clear.sunColor);
  for (const y of [1, -1]) {
    const zenith = lighting({ eclipse: { progress: 0.3 }, sunDirection: [0, y, 0] });
    assert.ok(zenith.sunColor.every(Number.isFinite));
  }
});

test("invalid sky extensions are rejected before an update", () => {
  for (const bad of [
    { eclipse: { progress: 1.02 } },
    { eclipse: { progress: 0.4, inclination: Infinity } },
    { clouds: { distance: -20 } },
    { clouds: { cirrus: 1.5 } },
    { clouds: { convection: -0.1 } },
    { clouds: { storm: -0.1 } },
    { clouds: { storm: 1.01 } },
  ])
    assert.throws(() => lighting(bad), RangeError);
});
