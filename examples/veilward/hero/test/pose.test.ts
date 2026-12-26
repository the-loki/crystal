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
