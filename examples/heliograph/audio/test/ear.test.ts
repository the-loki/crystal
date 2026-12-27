import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { initial } from "../../flight/state.ts";
import { stand } from "../../survey/route.ts";
import { start } from "../../survey/state.ts";
import { shotAt, views } from "../../tour/views.ts";
import { ear, project } from "../ear.ts";

function flight() {
  const s = start(new Game().world.create(), [], stand);
  s.phase = "flight";
  s.camera = 2;
  const f = initial(0, 40, false);
  return { s, f };
}

test("Every tour listens from the sampled eye, including a running train under a paused camera", () => {
  const { s, f } = flight();
  s.phase = "dock";
  for (const v of views) {
    const frame = Math.floor(v.frames * 0.5);
    s.tour = { id: v.id, frame, playing: false, lighting: true };
    const shot = shotAt(v.id, frame, 140, 16 / 9);
    const sample = ear(s, f, stand, 8400, 1 / 60, 3);
    assert.deepEqual(sample.position, shot.position);
    assert.equal(sample.hour, v.hour);
    assert.ok(Math.abs(Math.hypot(...sample.forward) - 1) < 1e-6);
    assert.ok(Math.abs(Math.hypot(...sample.right) - 1) < 1e-6);
    assert.ok(Math.abs(sample.forward.reduce((c, n, i) => c + n * sample.right[i], 0)) < 1e-6);
    assert.equal(sample.hush, v.id === "umbra" ? 1 : 0);
    const speed = Math.hypot(...sample.velocity);
    if (v.id === "freight") assert.ok(speed > 34 && speed < 38);
    else if (v.id === "migration") assert.ok(speed > 11 && speed < 21);
    else assert.equal(speed, 0);
    s.tour.lighting = false;
    const manual = ear(s, f, stand, 8400, 1 / 60, 3);
    assert.equal(manual.hour, 3);
    assert.equal(manual.hush, 0);
  }
});

test("Pan follows a pilot's free look and gently centres sources above and below the observer", () => {
  const { s, f } = flight();
  const here = ear(s, f, [0, 0, 0], 90, 1 / 60, 14);
  assert.deepEqual(here.position, [0, 0, 0]);
  assert.ok(project(here, [60, 0, 0], 250).pan > 0.6);
  assert.ok(project(here, [-60, 0, 0], 250).pan < -0.6);
  assert.equal(project(here, [0, 45, 0], 250).pan, 0);
  s.look.yaw = Math.PI;
  assert.ok(project(ear(s, f, [0, 0, 0], 90, 1 / 60, 14), [60, 0, 0], 250).pan < -0.6);
});
test("Stationary sources recede without jumps, approach pitch is bounded, co-moving pitch stays neutral", () => {
  const { s, f } = flight();
  const e = ear(s, { ...f, velocity: [310, 0, 0] }, [0, 0, 0], 90, 1 / 60, 17);
  const front = project(e, [50, 0, 0], 500),
    aft = project(e, [-50, 0, 0], 500);
  assert.ok(front.shift > 1 && front.shift < 1.24);
  assert.ok(aft.shift < 1 && aft.shift > 0.77);
  assert.equal(project(e, [50, 0, 0], 500, e.velocity).shift, 1);
  assert.equal(project(e, [0, 0, 0], 500).pan, 0);
  let prior = 1;
  for (let d = 0; d <= 600; d += 3) {
    const m = project(e, [d, 0, 0], 500);
    assert.ok(m.gain <= prior && m.gain >= 0);
    if (d >= 500) assert.equal(m.gain, 0);
    prior = m.gain;
  }
});
