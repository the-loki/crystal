import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { createPhysics, physicsSystem, pose, type Vec3 } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { heightAt } from "../../cascade/test/terrain.ts";
import { createFlight, flight, pilot } from "../../flight/index.ts";
import { oasisColliders } from "../index.ts";
import { createWetland } from "../placement.ts";

test("HR-07 skims the lagoon at boost, hits a spring column and a tall palm and resets in clear water", async (t) => {
  const game = new Game();
  const { world } = game,
    memory = new Memory();
  const wet = createWetland(heightAt, memory);
  const spawn: Vec3 = [4912, 77, 11104];
  const { physics, plugin, id } = createFlight(world, {
    heightAt: wet.heightAt,
    levelAt: wet.levelAt,
    colliders: oasisColliders(wet),
    spawn,
    memory,
  });
  const solver = await createPhysics({ ...physics, memory });
  game.use(physicsSystem(solver)).use(plugin);
  t.after(async () => {
    await game.dispose();
    wet.destroy();
    assert.equal(memory.status().count, 0);
  });
  const input = world.require(id, pilot),
    state = world.require(id, flight);
  const position = () => world.require(id, pose).position;
  async function launch(position: Vec3, heading: number) {
    input.warp = { position, heading };
    await game.step();
    assert.ok(!state.crashed);
    Object.assign(input, { hover: false, throttle: 1, boost: true, assist: false });
  }
  await launch(spawn, Math.atan2(824, 632));
  for (let i = 0; i < 600 && position()[0] < 5736 && !state.crashed; i++) await game.step();
  assert.ok(!state.crashed && state.speed > 292 && position()[0] >= 5736);
  assert.ok(Math.abs(position()[2] - 10472) < 6 && Math.abs(position()[1] - 77) < 1);
  await launch([5182, 85, 10921], 0);
  for (let i = 0; i < 260 && !state.crashed; i++) await game.step();
  assert.ok(state.crashed && state.impact > 33);
  assert.ok(position()[2] > 10761 && position()[2] < 10801);
  input.reset = true;
  await game.step();
  assert.ok(!state.crashed && state.speed === 0);
  assert.deepEqual(position(), spawn);
  await launch([5015, 77, 11018], Math.PI);
  for (let i = 0; i < 260 && !state.crashed; i++) await game.step();
  assert.ok(state.crashed && state.impact > 33);
  assert.ok(position()[2] > 11183 && position()[2] < 11199);
});
