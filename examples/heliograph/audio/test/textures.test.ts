import assert from "node:assert/strict";
import { test } from "node:test";
import { rate } from "../synthesis.ts";
import { accents, beds } from "../textures.ts";

function energy(a: Float32Array) {
  let sum = 0,
    power = 0,
    delta = 0,
    peak = 0;
  let previous = a[0];
  for (const n of a) {
    sum += n;
    delta += (n - previous) ** 2;
    power += n * n;
    peak = Math.max(peak, Math.abs(n));
    previous = n;
  }
  return {
    mean: sum / a.length,
    rms: Math.sqrt(power / a.length),
    step: Math.sqrt(delta / a.length),
    peak,
  };
}

test("All environmental voices are reproducible mono textures with a bounded resident footprint", () => {
  let bytes = 0;
  for (const [clip, render] of Object.entries({ ...beds, ...accents })) {
    const a = render();
    bytes += a.byteLength;
    assert.deepEqual(a, render(), clip);
    const { mean, rms, peak, step } = energy(a);
    assert.ok(
      Math.abs(mean) < 0.002 && rms > 0.023 && rms <= 0.24 && peak <= 0.87,
      JSON.stringify({ clip, rms, mean, peak }),
    );
    if (clip in beds) {
      assert.ok(a.length > rate * 1.5);
      assert.ok(Math.abs(a[0] - a[a.length - 1]) < 4.5 * step, clip);
    } else {
      assert.ok(Math.abs(a[0]) + Math.abs(a[a.length - 1]) < 0.0004, clip);
    }
  }
  assert.ok(bytes <= 4 * 1024 * 1024, String(bytes));
});

test("The plunge has weight below the spray, the engine below its wheel noise, and reeds sound drier than surf", () => {
  const brightness = (render: () => Float32Array) => {
    const { step, rms } = energy(render());
    return step / rms;
  };
  assert.ok(brightness(beds.plunge) * 2.4 < brightness(beds.spray));
  assert.ok(brightness(beds.traction) * 1.8 < brightness(beds.axles));
  assert.ok(brightness(beds.wash) * 1.4 < brightness(beds.reeds));
});

test("The wheel seam spans three carriage lengths at 36 metres a second and contains paired axle contacts", () => {
  const a = beds.axles();
  assert.equal((a.length * 36) / rate, 96);
  let hits = 0;
  for (let car = 0; car < 3; car++) {
    for (const d of [2.4, 5.4, 21.8, 24.8]) {
      const i = Math.floor(((32 * car + d) * rate) / 36);
      const before = energy(a.subarray(i - 760, i - 120)).rms;
      const pull = energy(a.subarray(i, i + 640)).rms;
      if (pull > 1.6 * before) hits++;
    }
  }
  assert.ok(hits >= 10, String(hits));
});

test("Lapping water leaves pauses between shallow breaker impacts", () => {
  const water = beds.wash(),
    span = rate * 0.04;
  const power = [];
  for (let i = 0; i + span <= water.length; i += span)
    power.push(energy(water.subarray(i, i + span)).rms);
  power.sort((a, b) => a - b);
  assert.ok(power[Math.floor(0.94 * power.length)] > 2 * power[Math.floor(0.14 * power.length)]);
});
