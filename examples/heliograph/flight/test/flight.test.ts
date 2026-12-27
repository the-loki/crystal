import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { Game } from "@crystal/core";
import { createPhysics, interpolatePose, physicsSystem, pose, type Vec3 } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { gearClearance } from "../../craft/landing.ts";
import { createFlight, type FlightOptions, flight, flightEvent, pilot } from "../index.ts";

const runway = { center: [2048, 512.12, 8480], size: [80, 0.4, 80] } as const;
async function sim(
  t: TestContext,
  options: FlightOptions = { heightAt: () => 512, colliders: [runway] },
) {
  const game = new Game();
  const memory = new Memory();
  const { world } = game;
  const { id, physics, plugin } = createFlight(world, { ...options, memory });
  const solver = await createPhysics({ ...physics, memory });
  const signals: string[] = [];
  game
    .use(physicsSystem(solver))
    .use(plugin)
    .use({
      name: "events",
      systems: [
        {
          phase: "late",
          run({ events }) {
            for (const { value } of events.read(flightEvent)) signals.push(value.type);
          },
        },
      ],
    });
  t.after(async () => {
    await game.dispose();
    assert.equal(memory.status().count, 0);
  });
  return {
    game,
    id,
    solver,
    signals,
    state: world.require(id, flight),
    input: world.require(id, pilot),
    position: () => world.require(id, pose).position,
  };
}

test("Elevated water supports a hover while a deck above it still permits landing", async (t) => {
  for (const deck of [false, true]) {
    const { game, state, input, position, signals } = await sim(t, {
      spawn: [2048, 82, 8480],
      heightAt: () => 68,
      levelAt: () => 68,
      colliders: deck ? [{ center: [2048, 72, 8480], size: [72, 2, 72] }] : [],
    });
    input.lift = -1;
    await game.step(270);
    assert.ok(
      Math.abs(position()[1] - (deck ? 73 + gearClearance : 71.4)) < 0.025,
      String(position()[1]),
    );
    assert.equal(state.grounded, deck);
    assert.equal(state.gear, deck ? 1 : 0);
    assert.equal(signals.includes("land"), deck);
  }
});

test("idle gear rests on the actual flight deck and a lift-settle cycle returns to it", async (t) => {
  const { game, input, state, position, signals } = await sim(t);
  assert.ok(state.grounded);
  await game.step(120);
  const start = position();
  assert.ok(Math.abs(start[1] - 512.32 - gearClearance) < 0.002);
  assert.equal(start[0], 2048);
  assert.equal(start[2], 8480);
  input.lift = 0.58;
  await game.step(140);
  assert.ok(!state.grounded && state.climb > 8 && position()[1] > 535);
  input.lift = 0;
  await game.step(120);
  const level = position()[1];
  await game.step(100);
  assert.ok(Math.abs(level - position()[1]) < 0.035);
  input.lift = -1;
  await game.step(360);
  assert.ok(state.grounded && state.gear > 0.99 && !state.crashed);
  assert.ok(Math.abs(position()[1] - start[1]) < 0.02);
  assert.deepEqual(signals, ["takeoff", "land"]);
});

test("cruise and boost follow the nose, bank into a turn and shed speed in hover", async (t) => {
  const { game, input, state, position, solver } = await sim(t);
  input.hover = false;
  input.throttle = 1;
  await game.step(380);
  assert.ok(state.speed > 196 && state.speed < 201);
  assert.ok(!state.grounded && !state.crashed && state.gear < 0.1);
  assert.ok(position()[2] < 7750);
  input.boost = true;
  await game.step(190);
  assert.ok(state.speed > 305 && state.speed < 312);
  assert.ok(solver.inspect().streamedBodies <= 10);
  input.turn = 0.7;
  input.pitch = 0.35;
  const x = position()[0],
    y = position()[1];
  await game.step(95);
  assert.ok(state.heading > 0.42 && state.bank > 0.4 && state.pitch > 0.15);
  assert.ok(position()[0] > x + 63 && position()[1] > y + 35);
  Object.assign(input, { hover: true, turn: 0, pitch: 0, boost: false });
  await game.step(420);
  assert.ok(state.speed < 0.12 && state.hover > 0.98);
  assert.ok(Math.abs(state.bank) < 0.01 && Math.abs(state.pitch) < 0.01);
});

test("a 310 m/s impact on a thin rotated wall is caught by Jolt before the aircraft can cross it", async (t) => {
  const wall = { center: [0, 45, -1631], size: [180, 140, 0.24], yaw: 0.19 } as const;
  const { game, input, state, position, signals } = await sim(t, {
    heightAt: () => 4,
    colliders: [wall],
    spawn: [0, 45, 12],
  });
  Object.assign(input, { hover: false, throttle: 1, boost: true, assist: false });
  for (let i = 0; i < 560 && !state.crashed; i++) await game.step();
  assert.ok(state.crashed && state.impact > 40);
  assert.ok(position()[2] > -1631);
  assert.equal(signals.filter((x) => x === "crash").length, 1);
  input.reset = true;
  await game.step();
  assert.ok(!state.crashed && state.speed === 0 && !input.reset && input.hover);
  assert.ok(position()[2] === 12);
  assert.equal(signals.at(-1), "reset");
});

test("one-shot warps cut interpolation, reload the local island and reject bad coordinates", async (t) => {
  const { game, id, input, state, position, signals } = await sim(t);
  const target: Vec3 = [-15198, 1760, -14970];
  input.warp = { position: target, heading: Math.PI * 4.5 };
  await game.step();
  assert.equal(input.warp, undefined);
  assert.deepEqual(position(), target);
  assert.deepEqual(interpolatePose(game.world, id, 0.14).position, target);
  assert.ok(Math.abs(state.heading - Math.PI / 2) < 1e-6);
  assert.equal(signals.at(-1), "warp");
  input.warp = { position: [123, 10, 99], heading: 0 };
  await game.step();
  assert.equal(input.warp, undefined);
  assert.deepEqual(position(), target);
  assert.equal(signals.at(-1), "rejected");
});

test("assisted flight anticipates a steep ridge and clears every rolling tile seam", async (t) => {
  const heightAt = (_: number, z: number) => 12 + Math.max(0, 344 - Math.abs(z + 1300) * 0.86);
  const { game, input, state, position } = await sim(t, {
    heightAt,
    colliders: [],
    spawn: [0, 23, 33],
  });
  Object.assign(input, { hover: false, throttle: 1, boost: true });
  for (let i = 0; i < 760; i++) {
    await game.step();
    assert.ok(!state.crashed);
    assert.ok(state.clearance >= 1.78);
  }
  assert.ok(position()[2] < -1700);
  assert.ok(position()[1] > 357);
});

test("an oblique contact slides, emits a scrape and recovers under pilot control", async (t) => {
  const wall = { center: [10, 32, -612], size: [0.6, 94, 420], yaw: -0.093 } as const;
  const { game, input, state, position, signals } = await sim(t, {
    heightAt: () => 0,
    colliders: [wall],
    spawn: [0, 32, 20],
  });
  Object.assign(input, { hover: false, throttle: 0.72, assist: false });
  for (let i = 0; i < 560 && !signals.includes("scrape"); i++) await game.step();
  assert.ok(signals.includes("scrape"));
  assert.ok(!state.crashed && state.speed > 95);
  input.turn = 1;
  await game.step(90);
  assert.ok(!state.crashed);
  assert.ok(position()[0] > 0);
});

test("the ceiling and outer boundary retain a boosted climbing aircraft without a reset", async (t) => {
  const { game, input, state, position, signals } = await sim(t, {
    heightAt: () => 0,
    colliders: [],
    spawn: [0, 5660, -14700],
  });
  Object.assign(input, { hover: false, throttle: 1, boost: true, pitch: 0.88 });
  let nearest = 0;
  for (let i = 0; i < 1600; i++) {
    await game.step();
    const [x, y, z] = position();
    nearest = Math.max(nearest, -z);
    assert.ok(y <= 5800 && Math.max(Math.abs(x), Math.abs(z)) <= 16000);
  }
  assert.ok(nearest > 15200 && position()[2] > -15800);
  assert.ok(!state.crashed);
  assert.deepEqual(signals, []);
});

test("assistance levels a full boost dive into a low pass without touching the water", async (t) => {
  const { game, input, state } = await sim(t, {
    heightAt: () => -20,
    colliders: [],
    spawn: [-9400, 1350, 14420],
  });
  Object.assign(input, { throttle: 1, pitch: -1, boost: true, hover: false });
  let lowest = Infinity;
  for (let i = 0; i < 1200; i++) {
    await game.step();
    lowest = Math.min(lowest, state.clearance);
    if (state.crashed) break;
  }
  assert.ok(
    !state.crashed && lowest > 4 && lowest < 15,
    "full dive should settle to a near-water skim",
  );
  assert.ok(state.speed > 306);
});

test("after impact the engines wind down and Jolt keeps moving the wreck until recovery", async (t) => {
  const wall = { center: [0, 62, -790], size: [150, 154, 0.32] } as const;
  const { game, state, input, position, signals } = await sim(t, {
    heightAt: () => 0,
    colliders: [wall],
    spawn: [0, 64, 0],
  });
  Object.assign(input, { hover: false, throttle: 1, boost: true });
  for (let i = 0; i < 500 && !state.crashed; i++) await game.step();
  const top = position()[1];
  assert.ok(state.crashed);
  await game.step(90);
  assert.ok(state.throttle === 0 && state.boost === 0);
  assert.ok(position()[1] < top - 5);
  assert.equal(signals.filter((type) => type === "crash").length, 1);
  input.warp = { position: [120, 45, -811], heading: 1.7 };
  await game.step();
  assert.ok(!state.crashed && state.impact === 0);
  assert.deepEqual(position(), [120, 45, -811]);
});
