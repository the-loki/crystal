import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/engine";
import { dive, type Input } from "../play.ts";

function setup() {
  const game = new Game<Input>({ seed: 11, hz: 60 });
  const level = dive(game.world);
  game.use(level);
  return { game, state: level.status };
}

test("Queued swim input takes effect on the next tick and stops at the reef boundary", async () => {
  const { game, state } = setup();
  const start = state();
  assert.equal(start.stage, 1);
  assert.equal(start.hearts, 3);
  assert.equal(start.shells.length, 5);
  assert.equal(start.collected, 0);
  game.send({ type: "swim", x: -1, y: 0 });
  assert.deepEqual(state().player, start.player);
  await game.step(15);
  assert.ok(state().player.x < start.player.x);
  await game.step(180);
  assert.equal(state().player.x, 0);
  assert.equal(state().player.y, start.player.y);
});

test("Aimed swimming picks up a shell once and leaves a visible burst from the event", async () => {
  const { game, state } = setup();
  const goal = state().shells[0];
  game.send({ type: "aim", ...goal });
  for (let i = 0; i < 120 && state().collected === 0; i++) await game.step();
  assert.equal(state().collected, 1);
  assert.equal(state().shells.length, 4);
  assert.ok(game.inspect().events.some((e) => e.name === "shell.collected"));
  assert.equal(state().bursts[0].kind, "shell");
  await game.step(120);
  assert.equal(state().collected, 1);
  assert.equal(state().bursts.length, 0);
  assert.ok(Math.hypot(state().player.x - goal.x, state().player.y - goal.y) < 3);
});

test("Dashing is directional, briefly invulnerable and rate-limited by active simulation", async () => {
  const { game, state } = setup();
  const x = state().player.x;
  game.send({ type: "swim", x: 1, y: 0 });
  game.send({ type: "dash" });
  await game.step(8);
  assert.ok(state().player.x > x + 80);
  assert.ok(state().player.shield > 0);
  assert.equal(state().bursts.filter((fx) => fx.kind === "dash").length, 1);
  const cooldown = state().player.cooldown;
  game.send({ type: "dash" });
  await game.step(2);
  assert.ok(state().player.cooldown < cooldown);
  assert.equal(state().bursts.filter((fx) => fx.kind === "dash").length, 1);
  game.send({ type: "pause" });
  await game.step();
  const paused = state();
  assert.equal(paused.mode, "paused");
  await game.step(120);
  assert.deepEqual(state(), paused);
  game.send({ type: "pause" });
  await game.step(120);
  assert.equal(state().mode, "swimming");
  assert.equal(state().player.cooldown, 0);
});

test("Following a jellyfish costs three separate hits, then restart restores the starting reef", async () => {
  const { game, state } = setup();
  const start = state();
  for (let i = 0; i < 400 && state().mode === "swimming"; i++) {
    const target = state().hazards[0];
    game.send({ type: "aim", x: target.x, y: target.y });
    await game.step();
  }
  assert.equal(state().hearts, 0);
  assert.equal(state().mode, "lost");
  assert.ok(state().time > 3);
  game.send({ type: "restart" });
  await game.step();
  assert.equal(state().mode, "swimming");
  assert.equal(state().hearts, 3);
  assert.equal(state().stage, 1);
  assert.equal(state().collected, 0);
  assert.deepEqual(state().shells, start.shells);
  assert.equal(game.world.inspect().total, 2 + start.shells.length + start.hazards.length);
});

test("All three reefs can be cleared by aiming and dashing, including a deterministic replay", async () => {
  const { game, state } = setup();
  const finish = game.record();
  const stages = new Set<number>();
  for (let i = 0; i < 400; i++) {
    const { mode, player, shells, stage } = state();
    if (mode !== "swimming") break;
    stages.add(stage);
    const distance = (p: { x: number; y: number }) => Math.hypot(p.x - player.x, p.y - player.y);
    const target = shells.sort((a, b) => distance(a) - distance(b))[0];
    game.send({ type: "aim", ...target });
    if (player.cooldown === 0 && distance(target) > 136) game.send({ type: "dash" });
    await game.step(9);
  }
  assert.deepEqual([...stages], [1, 2, 3]);
  assert.equal(state().mode, "won");
  assert.equal(state().total, 18);
  const replay = setup();
  await replay.game.replay(finish());
  assert.deepEqual(replay.state(), state());
});

test("Releasing movement while paused stops steering when the dive resumes", async () => {
  const { game, state } = setup();
  game.send({ type: "swim", x: 1, y: 0 });
  await game.step(20);
  game.send({ type: "pause" });
  game.send({ type: "swim", x: 0, y: 0 });
  await game.step(12);
  const x = state().player.x;
  game.send({ type: "pause" });
  await game.step(60);
  assert.ok(state().player.x - x < 23);
});

test("A restart in the same step discards effects of earlier input", async () => {
  const { game, state } = setup();
  game.send({ type: "dash" });
  game.send({ type: "restart" });
  await game.step();
  assert.equal(state().player.cooldown, 0);
  assert.deepEqual(state().bursts, []);
});

test("A dash after coasting keeps the last swim direction", async () => {
  const { game, state } = setup();
  game.send({ type: "swim", x: 0, y: -1 });
  await game.step(8);
  game.send({ type: "swim", x: 0, y: 0 });
  await game.step(45);
  const { x, y } = state().player;
  game.send({ type: "dash" });
  await game.step(6);
  assert.ok(state().player.y < y - 65);
  assert.equal(state().player.x, x);
});
