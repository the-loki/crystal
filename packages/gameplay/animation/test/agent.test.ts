import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Game } from "@crystal/core";
import { parseGLB } from "@crystal/gltf";
import { rig } from "../../../content/gltf/test/rig.ts";
import { animationOperations } from "../src/agent.ts";
import {
  type AnimationInput,
  animation,
  animationEvent,
  animationSystem,
  player,
} from "../src/index.ts";

type Input = { kind: "animation"; command: AnimationInput } | { kind: "other" };
function setup() {
  const model = parseGLB(rig().build());
  const game = new Game<Input>({ hz: 8 });
  const frames: unknown[] = [];
  const state = player(model, { markers: [{ clip: "bend", time: 0.5, name: "peak" }] });
  game.world.set(game.world.create(), animation, state);
  game.use(
    animationSystem<Input>((item) => (item.kind === "animation" ? item.command : undefined)),
  );
  game.use({
    name: "capture",
    systems: [
      {
        phase: "late",
        run({ events }) {
          frames.push({
            pose: model.skins[0].palette.slice(),
            events: events.read(animationEvent),
          });
        },
      },
    ],
    dispose: () => model.destroy(),
  });
  return { game, frames, state };
}
test("Agent inspection omits resources and authorized changes replay through the same input path", async () => {
  const { game, frames, state } = setup();
  const catalog = new Catalog();
  const dispose = catalog.install(
    animationOperations({
      world: game.world,
      send: (command) => game.send({ kind: "animation", command }),
    }),
  );
  const read = catalog.connect(["read"]),
    debug = catalog.connect(["debug"]),
    write = catalog.connect(["write"]);
  const info = await read.invoke("animation.state", { entities: [1, 2] });
  assert.ok(info.ok);
  assert.doesNotMatch(JSON.stringify(info.value), /palette|matrix|target|Elbow/);
  assert.equal((await read.invoke("animation.clips", { entity: 1 })).ok, false);
  const page = await debug.invoke("animation.clips", { entity: 1, offset: 1, limit: 1 });
  assert.ok(page.ok);
  assert.match(JSON.stringify(page.value), /bend/);
  assert.doesNotMatch(JSON.stringify(page.value), /slide/);
  const joint = await debug.invoke("animation.joints", { entity: 1, skin: 0, offset: 1 });
  assert.ok(joint.ok);
  assert.match(JSON.stringify(joint.value), /Elbow/);
  const id = "animation.control";
  const play = { entity: 1, change: { action: "play", clip: "bend", fade: 0.5 } };
  assert.equal((await read.invoke(id, play)).ok, false);
  for (const change of [
    { action: "play", clip: 99 },
    { action: "speed", speed: 20 },
    { action: "seek", time: Infinity },
    { action: "erase" },
  ]) {
    assert.equal((await write.invoke(id, { entity: 1, change })).ok, false);
  }
  assert.equal(game.inspect().pending, 0);
  const stop = game.record();
  assert.ok((await write.invoke(id, play)).ok);
  assert.equal(state.track.clip, 0);
  await game.step(4);
  assert.equal(state.track.clip, 1);
  assert.ok((await write.invoke(id, { entity: 1, change: { action: "speed", speed: -2 } })).ok);
  game.send({ kind: "other" });
  await game.step(3);
  const tape = stop();
  dispose();
  await game.dispose();
  const replay = setup();
  await replay.game.replay(tape);
  assert.deepEqual(replay.frames, frames);
  await replay.game.dispose();
});
