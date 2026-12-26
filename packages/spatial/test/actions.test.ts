import assert from "node:assert/strict";
import test from "node:test";
import { Catalog, inputCommand, inspectComponent, schema as s } from "@crystal/agent";
import { Game } from "@crystal/core";
import { local, Spatial, spawn } from "../src/index.ts";

function crane() {
  const game = new Game<{ height: number }>();
  const scene = new Spatial(game.world);
  const lift = spawn(game.world);
  const hook = spawn(game.world, { parent: lift, position: [0, -0.5, 0] });
  game.use({
    name: "crane",
    systems: [
      {
        phase: "update",
        run({ world, inputs }) {
          for (const { height } of inputs) world.set(lift, local, { position: [0, height, 0] });
        },
      },
    ],
  });
  const catalog = new Catalog();
  catalog.install([
    inspectComponent(game.world, local, {
      id: "crane.local",
      summary: "Inspect local positions",
      project: (value) => ({ position: value.position ?? [0, 0, 0] }),
    }),
    inputCommand(game, {
      id: "crane.raise",
      summary: "Raise the hook",
      input: s.object({ height: s.number({ minimum: 0, maximum: 8 }) }),
      command: ({ height }) => ({ height }),
    }),
  ]);
  return { game, scene, hook, lift, catalog };
}

test("authorized inputs steer the same ECS transform on playback without recording matrices", async () => {
  const { game, scene, hook, lift, catalog } = crane();
  const stop = game.record();
  const observer = catalog.connect(["read"]),
    operator = catalog.connect(["write"]);
  assert.equal((await observer.invoke("crane.raise", { height: 2 })).ok, false);
  assert.equal((await operator.invoke("crane.raise", { height: 9 })).ok, false);
  assert.equal((await operator.invoke("crane.raise", { height: 2 })).ok, true);
  scene.sync();
  assert.equal(scene.matrix(hook)?.[13], -0.5);
  await game.step();
  scene.sync();
  assert.equal(scene.matrix(hook)?.[13], 1.5);
  assert.deepEqual(await observer.invoke("crane.local", { entities: [lift] }), {
    ok: true,
    value: [{ id: lift, value: { position: [0, 2, 0] } }],
  });
  const tape = stop();
  assert.deepEqual(tape.events, [{ tick: 1, inputs: [{ height: 2 }] }]);
  const playback = crane();
  await playback.game.replay(tape);
  playback.scene.sync();
  assert.deepEqual(playback.scene.matrix(playback.hook), scene.matrix(hook));
});
