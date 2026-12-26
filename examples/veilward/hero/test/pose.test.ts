import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "@crystal/geometry";
import { type HeroInput, heroSockets } from "../pose.ts";

const stand: HeroInput = { position: [0, 0, 0], yaw: 0, time: 0.24 };
function distance(a: Vec3, b: Vec3) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("Soles stay on the foot plane and sockets follow position and facing", () => {
  const { chest, feet, tip, grip, core } = heroSockets(stand);
  assert.ok(chest[1] > 1.25 && chest[1] < 1.57);
  assert.ok(core[2] > chest[2] && core[1] > 1.28);
  assert.ok(feet[0][0] > 0 && feet[1][0] < 0);
  for (const foot of feet) assert.ok(Math.abs(foot[1]) < 0.0001);
  assert.ok(grip[0] < -0.22 && grip[1] > 0.68 && grip[1] < 1.14);
  assert.ok(tip[0] < grip[0] && tip[1] > 0.075);
  const moved = heroSockets({ ...stand, position: [-3, 2, 8], yaw: Math.PI / 2 });
  assert.ok(distance(moved.tip, [tip[2] - 3, tip[1] + 2, 8 - tip[0]]) < 0.0001);
});

test("Walk and run have support and swing phases, with no planted foot sliding", () => {
  for (const speed of [1.6, 5.5]) {
    const samples = Array.from(
      { length: 300 },
      (_, i) =>
        heroSockets({
          ...stand,
          position: [0, 0, i * 0.01],
          time: (i * 0.01) / speed,
          speed,
          distance: i * 0.01,
        }).feet[0],
    );
    const support = samples.filter((p) => Math.abs(p[1]) < 0.0001);
    assert.ok(support.length > 52 && support.length < 240);
    assert.ok(Math.max(...samples.map((p) => p[1])) > (speed > 4 ? 0.14 : 0.07));
    assert.ok(Math.min(...samples.map((p) => p[1])) > -0.0001);
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1],
        b = samples[i];
      if (Math.max(a[1], b[1]) < 0.0001) assert.ok(Math.abs(a[2] - b[2]) < 0.001, "sliding stance");
      assert.ok(distance(a, b) < 0.037, "noncontinuous foot");
    }
  }
});

test("Authored actions preserve blade length, support crossfades and repeat from a replay", () => {
  const actions = [
    "idle",
    "walk",
    "run",
    "guard",
    "parry",
    "burst",
    "heal",
    "jump",
    "land",
    "dodge",
    "attack1",
    "attack2",
    "attack3",
    "hit",
    "down",
    "victory",
  ] as const;
  const distance0 = ({ grip, tip }: ReturnType<typeof heroSockets>) => distance(grip, tip);
  const base = heroSockets(stand);
  for (const action of actions) {
    const input = { ...stand, action, phase: 0.54 };
    const pose = heroSockets(input);
    assert.deepEqual(heroSockets(input), pose);
    if (action !== "idle") assert.ok(distance(pose.tip, base.tip) > 0.05, action);
    const next = heroSockets({
      ...stand,
      action: "dodge",
      phase: 0.16,
      previous: { action, phase: 0.54 },
      weight: 0,
    });
    assert.ok(distance(next.tip, pose.tip) < 0.001);
    let prior = heroSockets({ ...input, phase: 0 });
    for (let i = 1; i <= 100; i++) {
      const p = heroSockets({ ...input, phase: i / 100 });
      assert.ok(Math.abs(distance0(p) - distance0(base)) < 0.00001);
      assert.ok(distance(prior.tip, p.tip) < 0.31, action);
      prior = p;
    }
  }
  const hit = (action: NonNullable<HeroInput["action"]>, phase: number) =>
    heroSockets({ ...stand, action, phase });
  assert.ok(hit("attack1", 0.55).tip[2] > 1);
  assert.ok(hit("attack2", 0.55).tip[2] > 1);
  assert.ok(hit("attack3", 0.55).tip[2] > 1);
  assert.ok(hit("down", 1).chest[1] < 0.32);
  assert.ok(hit("victory", 1).tip[1] > 2.5);
  assert.ok(hit("jump", 0.5).feet[0][1] > 0.18);
  assert.ok(hit("land", 0.5).chest[1] < 1.18);
});

test("Complete combo clips share exact grip and blade contacts at each cut", () => {
  for (const [action, next] of [
    ["idle", "attack1"],
    ["attack1", "attack2"],
    ["attack2", "attack3"],
    ["attack3", "idle"],
  ] as const) {
    assert.deepEqual(
      heroSockets({ ...stand, action, phase: 1 }),
      heroSockets({ ...stand, action: next, phase: 0 }),
    );
  }
});

test("Walk and run clips continue from game time when no phase is supplied", () => {
  for (const action of ["walk", "run"] as const) {
    const now = heroSockets({ ...stand, action });
    const later = heroSockets({ ...stand, action, time: stand.time + 0.2 });
    assert.ok(distance(now.feet[0], later.feet[0]) > 0.12, action);
  }
});

import { pose } from "../pose.ts";

const sample = (action: NonNullable<HeroInput["action"]>, phase: number) =>
  pose({ ...stand, action, phase });
function origin(m: Float32Array): Vec3 {
  return [m[12], m[13], m[14]];
}
test("Guard loops with a raised diagonal edge and parry counters within fourteen steps", () => {
  const guard = sample("guard", 0).sockets;
  assert.deepEqual(guard, sample("guard", 1).sockets);
  assert.deepEqual(guard, sample("parry", 0).sockets);
  assert.deepEqual(guard, sample("parry", 1).sockets);
  assert.ok(guard.tip[1] > 1.72 && guard.grip[1] > 1.03);
  assert.ok(guard.grip[2] > 0.34 && guard.tip[2] > 0.42);
  assert.ok(guard.grip[0] < -0.157 && guard.tip[0] > 0.237);
  assert.ok(distance(guard.tip, sample("guard", 0.46).sockets.tip) > 0.03);
  const counter = sample("parry", 14 / 34).sockets;
  const catchEdge = sample("parry", 0.202).sockets;
  assert.ok(counter.tip[2] > 1.61 && Math.abs(counter.tip[0]) < 0.196);
  assert.ok(catchEdge.tip[0] < -0.453);
  for (let tick = 0; tick <= 34; tick++) {
    const { feet } = sample("parry", tick / 34).sockets;
    for (const [i, foot] of feet.entries()) assert.ok(distance(foot, guard.feet[i]) < 0.001);
  }
});

test("Guard breathes on its own clock and snaps upward only during entry", () => {
  const a = heroSockets({ ...stand, action: "guard", time: 0 });
  const b = heroSockets({ ...stand, action: "guard", time: 0.75 });
  assert.ok(distance(a.tip, b.tip) > 0.03);
  const rise = heroSockets({ ...stand, action: "guard", phase: 0, weight: 0.74 });
  assert.ok(rise.grip[1] > a.grip[1] + 0.023);
  assert.deepEqual(sample("guard", 0.5).sockets, sample("guard", 1.5).sockets);
});

test("Healing covers the energy core at the pulse and keeps both soles on the ground", () => {
  const p = sample("heal", 0.58);
  const { sockets: s, bones: b } = p;
  assert.ok(distance(origin(b.leftFist), s.core) < 0.13);
  assert.ok(origin(b.leftFist)[2] > s.core[2] + 0.046);
  assert.ok(s.grip[0] < -0.36 && s.tip[0] < -0.97);
  for (let i = 0; i <= 62; i++) {
    const current = sample("heal", i / 62);
    assert.ok(current.sockets.feet.every((f) => Math.abs(f[1]) < 0.0001));
    assert.ok(current.sockets.tip[1] > 0.04);
  }
  for (const phase of [0, 1]) assert.deepEqual(sample("heal", phase).sockets, heroSockets(stand));
});

test("Burst compresses, spins once in flight, reaches forward at impact, and plants before recovery", () => {
  const pull = sample("burst", 0.176).sockets;
  const hit = sample("burst", 0.51).sockets;
  const land = sample("burst", 0.746).sockets;
  assert.ok(pull.chest[1] < 1.157 && pull.grip[2] < 0.282);
  assert.ok(hit.tip[2] > 1.351 && Math.abs(hit.tip[0]) < 0.291);
  assert.ok(hit.tip[1] > 0.9 && hit.tip[1] < 1.588);
  assert.ok(hit.feet.every((p) => p[1] > 0.113));
  assert.ok(land.chest[1] < 1.139);
  for (const t of [0, 1]) assert.deepEqual(sample("burst", t).sockets, heroSockets(stand));
  let turn = 0,
    prev = sample("burst", 0);
  for (let i = 1; i <= 144; i++) {
    const now = sample("burst", i / 144),
      p = now.sockets;
    const facing = (m: Float32Array) => Math.atan2(m[8], m[10]);
    const delta = facing(now.bones.hip) - facing(prev.bones.hip);
    const arc = Math.atan2(Math.sin(delta), Math.cos(delta));
    turn += arc;
    if (Math.abs(arc) > 0.026) assert.ok(p.feet.every((f) => f[1] > 0.001));
    assert.ok(distance(prev.sockets.tip, p.tip) < 0.34);
    for (const [j, foot] of p.feet.entries()) {
      assert.ok(foot[1] >= -0.0001);
      if (foot[1] < 0.0001) assert.ok(distance(foot, heroSockets(stand).feet[j]) < 0.001);
    }
    prev = now;
  }
  assert.ok(Math.abs(Math.abs(turn) - Math.PI * 2) < 0.001);
});
