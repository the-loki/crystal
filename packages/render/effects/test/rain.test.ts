import assert from "node:assert/strict";
import { test } from "node:test";
import { rainMesh } from "@crystal/effects";
import { packRain, rainBytes } from "../src/rain.ts";

test("Each streak is indexed independently and a partial compute group is valid", () => {
  const mesh = rainMesh(129);
  assert.equal(mesh.vertices.length, 129 * 48);
  assert.equal(mesh.indices.length, 129 * 6);
  assert.deepEqual([...mesh.indices.slice(-6)], [512, 513, 514, 514, 513, 515]);
  for (const n of [0, -1, 0.5, 262145, NaN]) assert.throws(() => rainMesh(n), RangeError);
});

test("Rain phases keep the same world positions at camera cuts and long simulation times", () => {
  const data = new Float32Array(rainBytes / 4);
  const base = {
    time: 5e6,
    eye: [12500, 1640, -1530] as const,
    wind: [8, 2] as const,
    radius: 32,
    strength: 0.34,
  };
  packRain(data, base);
  const first = data.slice();
  packRain(data, { ...base, eye: [12564, 1640, -1594] });
  assert.deepEqual(data, first);
  packRain(data, { ...base, time: base.time + 1 / 60 });
  const phase = (a: number, b: number) => (((a - b + 1.5) % 1) - 0.5) * 64;
  for (let i = 16; i < data.length; i += 4) {
    assert.ok(phase(data[i], first[i]) > 0.04);
    assert.ok(phase(data[i + 1], first[i + 1]) < -0.08);
  }
  packRain(data, base);
  assert.deepEqual(data, first);
  for (const invalid of [
    { time: NaN },
    { eye: [Infinity, 0, 0] as const },
    { strength: -1 },
    { strength: 1.1 },
    { radius: 0 },
    { wind: [-Infinity, 0] as const },
    { speed: 0 },
    { velocity: [0, NaN, 0] as const },
    { shutter: -1 },
  ])
    assert.throws(() => packRain(data, { ...base, ...invalid }), RangeError);
});
