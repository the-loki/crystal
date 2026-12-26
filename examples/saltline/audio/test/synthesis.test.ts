import assert from "node:assert/strict";
import { test } from "node:test";
import { BudgetError, Memory } from "@crystal/resources";
import { clips } from "../clips.ts";
import { drums, score } from "../music.ts";
import { air, exhaust, rate, tire } from "../synthesis.ts";

function power(samples: Float32Array) {
  return Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
}

function signal(make: () => Float32Array) {
  const data = make();
  assert.deepEqual(data, make());
  assert.ok(data.every((v) => Math.abs(v) < 1));
  assert.ok(Math.abs(data.reduce((s, x) => s + x, 0) / data.length) < 0.015);
  const rms = power(data);
  assert.ok(rms > 0.08 && rms < 0.43, String(rms));
  const slope = power(data.subarray(1).map((value, i) => value - data[i]));
  assert.ok(Math.abs(data[0] - data[data.length - 1]) < slope * 3 + 0.01);
  return data;
}

function tone(data: Float32Array, hz: number) {
  let x = 0,
    y = 0;
  for (let i = 0; i < data.length; i++) {
    const phase = (2 * Math.PI * hz * i) / rate;
    x += data[i] * Math.cos(phase);
    y += data[i] * Math.sin(phase);
  }
  return (Math.hypot(x, y) * 2) / data.length;
}

test("the exhaust fires four times per revolution with audible fractional orders", () => {
  for (const rpm of [1200, 4200] as const) {
    const data = signal(() => exhaust(rpm));
    const main = tone(data, rpm / 15);
    assert.ok(main > 0.09, String(main));
    const secondary = [2, 3, 4, 5].map((k) => tone(data, (k * rpm) / 120));
    assert.ok(Math.max(...secondary) > 0.035, String(secondary));
  }
});

test("road, turbo, sea, wind and sliding rubber loop without DC or a hard splice", () => {
  const powers = new Set<number>();
  for (const name of ["road", "jet", "surf", "wind"] as const) {
    const left = signal(() => air(name, 0)),
      right = signal(() => air(name, 1));
    assert.notDeepEqual(left, right);
    powers.add(power(left));
  }
  powers.add(power(signal(tire)));
  assert.equal(powers.size, 5);
});

test("an eight-bar stereo score locks to its two-bar drum pattern", () => {
  const left = signal(() => score(0)),
    right = signal(() => score(1)),
    kit = signal(drums);
  assert.equal(left.length, rate * 16);
  assert.notDeepEqual(left, right);
  assert.equal(left.length, kit.length * 4);
  for (let i = 0; i < kit.length; i += rate / 2)
    assert.ok(power(kit.subarray(i, i + 1200)) > power(kit.subarray(i + 9600, i + 10800)));
});

test("a small budget rejects synthesis before the first PCM buffer", () => {
  const memory = new Memory({ ram: 512 * 1024 });
  assert.throws(() => clips(memory), BudgetError);
  assert.equal(memory.usage().ram.peak, 0);
  assert.equal(memory.status().denied, 1);
});
