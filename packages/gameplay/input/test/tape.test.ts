import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog, inputCommand, schema } from "@crystal/agent";
import { component, Game } from "@crystal/core";
import { InputMap } from "@crystal/input";

type Input = { key: "dash"; down: boolean };
const runner = component<{ pressed: boolean; distance: number }>("runner");

function scene() {
  const game = new Game<Input>({ hz: 60, seed: 7 });
  game.world.set(game.world.create(), runner, { pressed: false, distance: 0 });
  game.use({
    name: "run",
    systems: [
      {
        phase: "input",
        run({ world, inputs }) {
          for (const { down } of inputs) world.singleton(runner).pressed = down;
        },
      },
      {
        phase: "update",
        run({ world }) {
          const state = world.singleton(runner);
          if (state.pressed) state.distance += 2;
        },
      },
    ],
  });
  return game;
}

async function record(source: "keyboard" | "gamepad" | "touch" | "agent") {
  const game = scene();
  const map = new InputMap<"dash">(({ action, down }) => game.send({ key: action, down }));
  map.add({
    name: "run",
    bindings: [
      { control: "key:Space", action: "dash" },
      { control: "button:0", action: "dash" },
      { control: "zone:jump", action: "dash" },
    ],
  });
  const catalog = new Catalog();
  const remove = catalog.install([
    inputCommand(game, {
      id: "runner.dash",
      summary: "Press or release dash",
      input: schema.object({ down: schema.boolean() }),
      command: ({ down }) => ({ key: "dash", down }),
    }),
  ]);
  const agent = catalog.connect(["write"]);
  const denied = catalog.connect(["read"]);
  const finish = game.record();
  async function move(down: boolean) {
    if (source === "agent") {
      assert.equal((await denied.invoke("runner.dash", { down })).ok, false);
      assert.equal((await agent.invoke("runner.dash", { down })).ok, true);
    } else if (source === "gamepad") {
      map.sample(game.tick, [{ index: 1, buttons: [{ pressed: down }], axes: [] }]);
    } else {
      const control = source === "keyboard" ? "key:Space" : "zone:jump";
      if (down) map.press(control);
      else map.release(control);
    }
  }
  await move(true);
  await game.step(12);
  await move(false);
  await game.step(3);
  assert.deepEqual(game.world.singleton(runner), { pressed: false, distance: 24 });
  const tape = finish();
  remove();
  await game.dispose();
  return tape;
}

test("Keyboard, gamepad, touch and authorized commands produce identical replays of ECS actions", async () => {
  const keyboard = await record("keyboard");
  assert.deepEqual(await record("gamepad"), keyboard);
  assert.deepEqual(await record("touch"), keyboard);
  assert.deepEqual(await record("agent"), keyboard);
  const replay = scene();
  await replay.replay(keyboard);
  assert.equal(replay.tick, 15);
  assert.deepEqual(replay.world.singleton(runner), { pressed: false, distance: 24 });
  await replay.dispose();
});
