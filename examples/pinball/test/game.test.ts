import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { Game } from "@crystal/engine";
import { createPhysics, physicsSystem } from "@crystal/physics";
import { gameRules, type Input, status } from "../game.ts";
import { buildTable, hz } from "../table.ts";

async function machine(t: TestContext) {
  const game = new Game<Input>({ hz });
  const options = buildTable(game.world);
  const solver = await createPhysics(options);
  game.use(physicsSystem(solver)).use(gameRules(game.world));
  t.after(() => game.dispose());
  return {
    read: () => status(game.world),
    step: (count = 1) => game.step(count),
    press: (key: Input["key"], down = true) => game.send({ key, down }),
  };
}

test("The shooter stores spring energy, launches on release and scores off real contacts", async (t) => {
  const { read, press, step } = await machine(t);
  const start = read();
  assert.equal(start.phase, "ready");
  assert.equal(start.balls, 3);
  await step(hz);
  assert.ok(Math.abs(read().ball[1] - start.ball[1]) < 0.01);
  press("launch");
  await step(hz);
  assert.equal(read().power, 1);
  press("launch", false);
  await step(15);
  assert.equal(read().phase, "playing");
  assert.ok(read().ball[1] > start.ball[1] + 2);
  assert.equal(read().power, 0);
  await step(hz * 3);
  assert.ok(read().score > 0);
});

test("The two bats move independently, release and obey restart during play", async (t) => {
  const { read, press, step } = await machine(t);
  press("left");
  await step(6);
  assert.ok(Math.abs(read().bats.left - 0.5) < 1e-5);
  assert.equal(read().bats.right, 0);
  press("left", false);
  press("right");
  await step(16);
  assert.deepEqual(read().bats, { left: 0, right: 1 });
  press("launch");
  press("launch", false);
  await step(25);
  assert.equal(read().phase, "playing");
  press("restart");
  await step(20);
  const state = read();
  assert.equal(state.phase, "ready");
  assert.deepEqual(state.bats, { left: 0, right: 0 });
  assert.equal(state.score, 0);
});

test("A completed round can be replayed with a full rack of balls", async (t) => {
  const { read, press, step } = await machine(t);
  for (let i = 0; i < 3; i++) {
    press("launch");
    await step(24);
    press("launch", false);
    await step(2400);
    assert.equal(read().balls, 2 - i);
  }
  assert.equal(read().phase, "lost");
  assert.ok(Math.abs(read().ball[1]) < 10);
  press("restart");
  await step();
  assert.deepEqual([read().score, read().balls, read().phase, read().drums], [0, 3, "ready", 0]);
});

test("Full-power launches and mistimed flips cannot win without a return", async (t) => {
  const { read, press, step } = await machine(t);
  for (let i = 0; i < 3; i++) {
    press("launch");
    await step(96);
    press("launch", false);
    press("left");
    await step(12);
    press("left", false);
    await step(2388);
    assert.equal(read().phase, i === 2 ? "lost" : "ready");
  }
  assert.ok(read().score >= read().goal);
  assert.equal(read().returned, false);
});

test("Raising a bat after the ball has bounced only counts on renewed contact", async (t) => {
  const { read, press, step } = await machine(t);
  press("launch");
  await step(96);
  press("launch", false);
  await step(960);
  const bounce = read().ball[1];
  press("right");
  await step();
  assert.ok(read().ball[1] > bounce);
  assert.equal(read().returned, false);
  await step(10);
  assert.equal(read().returned, true);
});

test("Live shots with timed flipper returns can clear the festival", async (t) => {
  const { read, press, step } = await machine(t);
  let flips = 0;
  for (const charge of [6, 30, 120]) {
    press("launch");
    await step(charge);
    press("launch", false);
    let last = "",
      pulse = 0;
    for (let tick = 1; tick <= 3600; tick++) {
      await step();
      const {
        phase,
        ball: [x, y],
      } = read();
      if (phase !== "playing") break;
      const active = tick >= pulse + 28 || tick < pulse + 12;
      const nearBats = y < -5.63 && y > -7.35 && x < 4.6;
      const control = active && nearBats ? (x < -0.65 ? "left" : "right") : "";
      if (last === control) continue;
      if (last === "left" || last === "right") press(last, false);
      if (control) {
        flips++;
        press(control);
        pulse = tick;
      }
      last = control;
    }
    if (read().phase === "won") break;
    press("right", false);
    press("left", false);
  }
  assert.ok(flips > 0);
  assert.equal(read().phase, "won");
  assert.ok(read().score >= read().goal);
  assert.equal(read().returned, true);
  press("restart");
  await step();
  assert.equal(read().returned, false);
});

test("A quick tap between adjacent ticks still lifts the bat before returning", async (t) => {
  const { read, press, step } = await machine(t);
  press("right");
  press("right", false);
  await step(6);
  assert.ok(read().bats.right > 0.4);
  await step(20);
  assert.equal(read().bats.right, 0);
});
