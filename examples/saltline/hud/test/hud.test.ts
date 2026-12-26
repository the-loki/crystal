import assert from "node:assert/strict";
import { test } from "node:test";
import { driver, gates, session } from "../../field.ts";
import { buttons, type HudState, hit, resultLayout, viewport } from "../layout.ts";
import { clock, proximity, readings } from "../telemetry.ts";

function field(touch = false): HudState {
  return {
    session: session([1, 2, 3, 4, 5], 6),
    drivers: [0, 1, 2, 3, 4].map(driver),
    time: 0,
    paused: false,
    touch,
  };
}

test("Clock rollover, gear, wheel speed and gate direction follow the race state", () => {
  const data = field();
  assert.equal(clock(59.9996), "01:00.000");
  assert.equal(clock(67.316), "01:07.316");
  const player = data.drivers[0];
  player.speed = 43;
  player.distance = 121;
  player.charge = 0.327;
  const value = readings(data);
  assert.equal(value.speed, 155);
  assert.equal(value.gate, 25);
  assert.equal(value.side, "left");
  assert.equal(value.energy, 33);
  player.distance = 152;
  player.lastGate = 0;
  data.car = { rpm: 5340, gear: 3, speed: 39 };
  assert.equal(readings(data).speed, 140);
  assert.equal(readings(data).gear, "3");
  assert.equal(readings(data).side, "right");
  player.lastGate = gates.length - 1;
  assert.equal(readings(data).gate, undefined);
});

test("Proximity arrows select one close rival on each side without changing race order", () => {
  const { drivers } = field();
  const me = drivers[0];
  me.distance = 16;
  assert.equal(proximity(drivers, 1)?.index, 2);
  assert.equal(proximity(drivers, -1)?.index, 1);
  assert.equal(proximity(drivers, -1)?.distance, 10);
  me.distance = 120;
  assert.equal(proximity(drivers, 1), undefined);
  assert.deepEqual(
    drivers.map((d) => d.index),
    [0, 1, 2, 3, 4],
  );
});

const displays = [
  [2560, 1440],
  [1280, 720],
  [1920, 1080],
  [820, 330],
  [844, 390],
  [320, 568],
  [390, 844],
  [1080, 2400],
  [1024, 768],
  [768, 1024],
];
test("Logical touch targets have clear physical hit areas on phones, tablets and wide monitors", () => {
  for (const [width, height] of displays) {
    const state = field(true);
    const view = viewport(width, height, state.touch);
    for (const phase of ["showcase", "countdown", "race", "finish"] as const) {
      state.session.phase = phase;
      for (const paused of [true, false]) {
        state.paused = paused;
        const zones = buttons(view, state);
        for (const b of zones) {
          assert.ok(b.width >= 44 && b.height >= 44, `small target ${b.action}`);
          assert.ok(
            b.x >= 0 &&
              b.y >= 0 &&
              b.x + b.width <= view.w + 0.01 &&
              b.y + b.height <= view.h + 0.01,
          );
          assert.equal(
            hit(
              zones,
              (b.x + b.width / 2) * view.scale,
              (b.y + b.height / 2) * view.scale,
              view.scale,
            ),
            b.action,
          );
          for (const c of zones) {
            if (c === b) continue;
            assert.ok(
              c.x + c.width <= b.x ||
                b.x + b.width <= c.x ||
                c.y + c.height <= b.y ||
                b.y + b.height <= c.y,
              `${width}x${height} overlaps ${b.action} and ${c.action}`,
            );
          }
        }
        const names = zones.map((z) => z.action);
        const required = paused
          ? ["pause", "restart", "camera", "assist", "hud"]
          : phase === "showcase"
            ? ["launch"]
            : phase === "finish"
              ? ["restart"]
              : ["left", "right", "gas", "brake", "boost", "handbrake", "pause"];
        for (const name of required) assert.ok(names.some((n) => n === name));
        assert.equal(hit(zones, -1, -1, view.scale), undefined);
      }
    }
  }
});

test("A hidden HUD removes desktop actions and readouts while pause remains accessible", () => {
  const data = field();
  const view = viewport(2560, 1440, false);
  data.session.hud = false;
  assert.equal(buttons(view, data).length, 0);
  data.paused = true;
  assert.ok(buttons(view, data).some((t) => t.action === "pause"));
});

test("The result sheet fades in without clipping a name while the portrait car and restart remain clear", () => {
  const state = field(true);
  state.session.phase = "finish";
  for (const [width, height] of [
    [390, 844],
    [1440, 2560],
    [640, 648],
    [844, 390],
    [1024, 768],
    [2560, 1440],
    [3440, 1440],
  ]) {
    const v = viewport(width, height, true);
    const [cta] = buttons(v, state);
    const entry = resultLayout(v, cta, 0);
    const final = resultLayout(v, cta, 2);
    const halfway = resultLayout(v, cta, 0.654);
    assert.equal(entry.opacity, 0);
    assert.ok(halfway.opacity > 0 && halfway.opacity < 1);
    assert.equal(final.opacity, 1);
    assert.ok(entry.sheet > 6);
    assert.ok(entry.sheet < halfway.sheet && halfway.sheet < final.sheet);
    assert.equal(final.sheet, final.left);
    assert.ok(final.left >= v.x - 1 && final.left + 505 * final.scale <= v.w - v.x + 1);
    const bottom = final.top + 469 * final.scale;
    assert.ok(bottom < cta.y - 6);
    if (v.portrait) {
      assert.ok(bottom < v.h * 0.512, `table covers the roof at ${width}x${height}`);
      assert.ok(cta.y > v.h * 0.83);
    } else {
      assert.ok(final.left + 505 * final.scale < v.w * 0.506);
    }
  }
});
