import assert from "node:assert/strict";
import { test } from "node:test";
import { initial } from "../../flight/state.ts";
import { levels } from "../mix.ts";
import { music } from "../score.ts";
import { flow, mallet, rotor, strings } from "../synthesis.ts";

test("Engine orders and the wind bed are repeatable, have headroom and seal their loop boundary", () => {
  for (const wave of [
    rotor,
    () => flow(19, 1.9, 145, 2100),
    () => strings(0),
    () => strings(1),
    mallet,
  ]) {
    const a = wave();
    assert.deepEqual(a, wave());
    let peak = 0,
      energy = 0,
      dc = 0;
    for (const v of a) {
      assert.ok(Number.isFinite(v));
      peak = Math.max(peak, Math.abs(v));
      energy += v * v;
      dc += v;
    }
    const rms = Math.sqrt(energy / a.length);
    assert.ok(
      peak <= 0.96 && rms > 0.025 && Math.abs(dc / a.length) < 0.002,
      `${peak} ${rms} DC ${dc / a.length}`,
    );
    assert.ok(Math.abs(a[0] - a[a.length - 1]) < 0.02);
  }
  assert.notDeepEqual(strings(0), strings(1));
});

test("Engine and environment sound follow actual flight and leave the eclipse quiet", () => {
  const slow = initial(0, 8, false);
  const fast = {
    ...slow,
    speed: 310,
    boost: 1,
    throttle: 1,
    hover: 0,
    velocity: [0, 0, -310] as const,
  };
  const a = levels(slow, 0, 0),
    b = levels(fast, 0, 0),
    c = levels(fast, 0, 1);
  assert.ok(a.fans.level > b.fans.level && b.turbines.rate > 1.4 * a.turbines.rate);
  assert.ok(b.air.level > 4 * a.air.level && b.water.level > 0);
  assert.ok(c.turbines.level < b.turbines.level * 0.3);
  assert.equal(levels(fast, 8, 0).water.level, 0);
  for (const row of [a, b, c])
    for (const { level, rate } of Object.values(row))
      assert.ok(level >= 0 && level <= 1 && rate >= 0.125 && rate <= 8);
});
test("Every part of the journey has a distinct scored variation and stable scheduling", () => {
  const heard = new Set<string>();
  for (let leg = 0; leg < 6; leg++) {
    const events = [];
    for (let tick = 0; tick < 3600; tick++) {
      const beat = music(tick, leg, 0.83);
      assert.deepEqual(beat, music(tick, leg, 0.83));
      for (const item of beat) {
        assert.ok(item.volume > 0 && item.volume < 0.7 && item.rate >= 0.125 && item.rate <= 8);
        events.push([tick, item.clip, item.rate]);
      }
    }
    assert.ok(events.length > 42 && events.length < 254);
    heard.add(JSON.stringify(events));
  }
  assert.equal(heard.size, 6);
});
