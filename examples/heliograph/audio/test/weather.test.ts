import assert from "node:assert/strict";
import { test } from "node:test";
import { initial } from "../../flight/state.ts";
import { levels } from "../mix.ts";
import { rate } from "../synthesis.ts";
import { roll, shower } from "../weather.ts";

function rms(pcm: Float32Array, start: number, span: number) {
  const part = pcm.subarray(Math.floor(rate * start), Math.floor(rate * (start + span)));
  return Math.sqrt(part.reduce((s, n) => s + n * n, 0) / part.length);
}
test("Rain on the canopy loops independently in each ear while thunder decays to silence", () => {
  const left = shower(7),
    right = shower(19),
    noise = roll();
  assert.deepEqual(left, shower(7));
  assert.notDeepEqual(left, right);
  assert.deepEqual(noise, roll());
  for (const track of [left, right, noise]) {
    assert.ok(track.every((y) => Math.abs(y) < 0.91));
    assert.ok(Math.abs(track[0] - track[track.length - 1]) < 0.025);
    assert.ok(rms(track, 0.1, 0.7) > 0.021);
  }
  assert.ok(rms(noise, 0.1, 0.25) > rms(noise, 2, 0.6));
  assert.ok(rms(noise, 2, 0.6) > rms(noise, 4.9, 0.15));
  assert.ok(rms(noise, 4.9, 0.15) < 0.012);
  const f = initial(0, 8, false);
  const rain = levels(f, 2000, 0, { rain: 1, sand: 0 });
  const dust = levels(f, 2000, 0, { rain: 0, sand: 1 });
  assert.ok(rain.rain.level > 0.25);
  assert.equal(dust.rain.level, 0);
  assert.ok(dust.air.level > rain.air.level);
});
