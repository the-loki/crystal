import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { type FoeAction, type FoeInput, foeSockets, foeSpecs } from "../pose.ts";

const base: FoeInput = { position: [0, 0, 0], yaw: 0, time: 0.72 };
function sample(slot: number, action: FoeAction, phase: number) {
  return foeSockets(slot, { ...base, action, phase });
}
function delta(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("Fixed combat slots share the actor scale and yaw of the host", () => {
  assert.deepEqual(
    foeSpecs.map((s) => s.kind),
    ["guard", "guard", "guard", "wing", "wing", "warden"],
  );
  assert.deepEqual(
    foeSpecs.map((s) => s.radius),
    [0.47, 0.47, 0.47, 0.49, 0.49, 1.35],
  );
  for (const [i, spec] of foeSpecs.entries()) {
    const state = foeSockets(i, base);
    assert.ok(state.head[1] > spec.height * 0.59);
    const turned = foeSockets(i, { ...base, position: [-4, 2, 3], yaw: Math.PI / 2 });
    for (const key of ["head", "core", "tip", "origin", "left", "right"] as const) {
      const [x, y, z] = state[key];
      assert.ok(delta(turned[key], [-4 + z, 2 + y, 3 - x]) < 0.0001);
    }
    const corpse = foeSockets(i, { ...base, dead: true });
    assert.ok(corpse.head[1] < state.head[1] * 0.46);
  }
  assert.throws(() => foeSockets(6, base));
});
test("Guard strike, flying bolt, sweeping hit, impact point and lightning origin follow the telegraph", () => {
  const guard = sample(0, "strike", 0.56);
  assert.ok(guard.tip[2] > 2.22 && guard.tip[2] < 2.45 && Math.abs(guard.tip[0]) < 0.15);
  const wing = sample(3, "shoot", 0.6);
  assert.ok(wing.origin[2] > 0.315 && wing.origin[1] > 1.48 && wing.origin[1] < 2.4);
  const warden = sample(5, "sweep", 0.59);
  assert.ok(warden.tip[2] > 5.07 && warden.tip[2] < 5.47 && Math.abs(warden.tip[0]) < 0.21);
  assert.ok(sample(5, "sweep", 0.43).tip[0] < -3);
  assert.ok(sample(5, "sweep", 0.75).tip[0] > 3);
  const slam = sample(5, "slam", 0.62);
  assert.ok(Math.abs(slam.tip[1]) < 0.195 && Math.abs(slam.tip[2] - 2.7) < 0.23);
  assert.ok(sample(5, "storm", 0.65).origin[1] > 6.28);
  assert.ok(sample(5, "awaken", 0.8).head[1] > 5.5);
});
test("Sweeping attacks carry speed through forward contact", () => {
  for (const [slot, action, phase] of [
    [0, "strike", 0.56],
    [5, "sweep", 0.59],
  ] as const) {
    const tip = (offset: number) => sample(slot, action, phase + offset).tip;
    const before = tip(-0.005),
      after = tip(0.005);
    assert.ok(before[0] < -0.067 && after[0] > 0.067, action);
    const crossing = delta(before, after);
    assert.ok(crossing > delta(tip(-0.015), before) * 0.85, action);
    assert.ok(crossing > delta(after, tip(0.015)) * 0.85, action);
  }
});
test("A replay can sample any action in isolation without crossing a discontinuity", () => {
  for (const [slot, action] of [
    [0, "strike"],
    [3, "shoot"],
    [3, "evade"],
    [5, "storm"],
    [5, "sweep"],
    [5, "slam"],
    [5, "awaken"],
    [5, "hit"],
    [5, "down"],
  ] as const) {
    assert.deepEqual(
      foeSockets(slot, { ...base, action, phase: 0.4, weight: 0 }),
      foeSockets(slot, base),
    );
    let last = sample(slot, action, 0);
    for (let i = 1; i <= 200; i++) {
      const now = sample(slot, action, i / 200);
      assert.ok(delta(now.tip, last.tip) < 0.66, action);
      assert.ok(delta(now.core, last.core) < 0.27, action);
      last = now;
    }
    assert.deepEqual(last, sample(slot, action, 1));
  }
});
