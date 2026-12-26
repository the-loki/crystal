import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { createPhysics, physicsSystem, pose } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { gearClearance } from "../../craft/index.ts";
import { createFlight, flight, pilot } from "../../flight/index.ts";
import { portColliders, portSite } from "../index.ts";

test("a Jolt body starts on the engraved plate and flies through both hangar doors into the north launch lane", async (t) => {
  const memory = new Memory(),
    game = new Game();
  const { id, physics, plugin } = createFlight(game.world, {
    colliders: portColliders(),
    heightAt: () => 512,
    memory,
  });
  const solver = await createPhysics({ ...physics, memory });
  game.use(physicsSystem(solver)).use(plugin);
  t.after(async () => {
    await game.dispose();
    assert.equal(memory.status().count, 0);
  });
  const state = game.world.require(id, flight),
    input = game.world.require(id, pilot);
  const position = () => game.world.require(id, pose).position;
  await game.step(90);
  const [x, y, z] = portSite;
  assert.ok(state.grounded && Math.abs(position()[1] - y - gearClearance) < 0.005);
  input.warp = { position: [x, y + 5.65, z + 112], heading: 0 };
  await game.step();
  assert.ok(position()[2] > z + 110);
  Object.assign(input, { assist: false, hover: false, throttle: 0.391 });
  for (let i = 0; i < 485; i++) {
    await game.step();
    assert.ok(!state.crashed && state.impact < 0.13);
  }
  assert.ok(position()[2] < z - 215);
});

test("the main landing surface, the service gallery and the four light towers have physical support", () => {
  const boxes = portColliders();
  function hit(x: number, y: number, z: number) {
    return boxes.some(
      (b) =>
        Math.abs(x + portSite[0] - b.center[0]) < b.size[0] / 2 &&
        Math.abs(y + portSite[1] - b.center[1]) < b.size[1] / 2 &&
        Math.abs(z + portSite[2] - b.center[2]) < b.size[2] / 2,
    );
  }
  for (const s of [-1, 1]) {
    assert.ok(hit(s * 13.76, 4.23, -9.35) && hit(s * 13.74, 6.22, 11.551));
    assert.ok(hit(s * 21.93, 4, 39));
    assert.ok(hit(s * 11.259, -0.19, 76.333));
  }
  assert.ok(boxes.length < 96);
});
