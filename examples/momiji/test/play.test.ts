import assert from "node:assert/strict";
import { test } from "node:test";
import { createParticles } from "@crystal/effects";
import { Game } from "@crystal/engine";
import { type Input, pilgrimage } from "../play.ts";

function game() {
  const game = new Game<Input>({ hz: 60 });
  const round = pilgrimage(game.world);
  const particles = createParticles<Input>();
  game.use(round).use(particles);
  return { game, get: round.status };
}
test("Holding and releasing in the marked interval lights each site once and ends at night", async () => {
  const { game: run, get } = game();
  for (const site of [0, 2, 1]) {
    run.send({ type: "focus", site });
    run.send({ type: "hold", active: true });
    await run.step(3);
    run.send({ type: "hold", active: false });
    await run.step();
    assert.ok(!get().lit[site]);
    run.send({ type: "hold", active: true });
    await run.step(1);
    const progress = get();
    await run.step(Math.round(progress.target * 60) - 1);
    run.send({ type: "hold", active: false });
    await run.step(1);
    assert.ok(get().lit[site]);
    assert.ok(run.inspect().events.some((e) => e.name === "effects.burst"));
    await run.step(67);
  }
  assert.equal(get().won, true);
  assert.equal(get().night, true);
  assert.equal(get().selected, -1);
  run.send({ type: "reset" });
  await run.step();
  assert.deepEqual(get().lit, [false, false, false]);
  assert.equal(get().won, false);
});
test("Free orbit is bounded and changing focus cancels a partially charged flame", async () => {
  const { game: run, get } = game();
  run.send({ type: "focus", site: 1 });
  run.send({ type: "hold", active: true });
  await run.step(37);
  run.send({ type: "overview" });
  run.send({ type: "orbit", yaw: 6, pitch: 3, zoom: -100 });
  run.send({ type: "hold", active: false });
  await run.step();
  assert.ok(get().pitch <= 0.75 && get().zoom >= 0.5);
  assert.deepEqual(get().lit, [false, false, false]);
  assert.equal(get().held, false);
});

test("Occlusion is an opt-in queued preference retained across a new round", async () => {
  const { game: run, get } = game();
  assert.equal(get().occlusion, false);
  run.send({ type: "occlusion", enabled: true });
  assert.equal(get().occlusion, false);
  await run.step();
  assert.equal(get().occlusion, true);
  run.send({ type: "reset" });
  await run.step();
  assert.equal(get().occlusion, true);
  run.send({ type: "occlusion", enabled: false });
  await run.step();
  assert.equal(get().occlusion, false);
});
