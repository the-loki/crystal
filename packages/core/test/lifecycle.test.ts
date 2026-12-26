import assert from "node:assert/strict";
import { test } from "node:test";
import { component, Game } from "../src/index.ts";

function gate() {
  let open = () => {};
  const done = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { done, open };
}

test("all disposal callers await the same teardown, with components available to finalizers", async () => {
  const game = new Game();
  const geometry = component<Uint8Array>("level.geometry");
  const tag = component<boolean>("level.tag");
  const id = game.world.create();
  game.world.set(id, geometry, new Uint8Array(128)).set(id, tag, true);
  const rows = game.world.query(geometry),
    joined = game.world.query(geometry, tag);
  assert.equal(joined.size, 1);
  const closing = gate();
  const order: string[] = [];
  game.use({
    name: "scene",
    systems: [],
    async dispose() {
      await closing.done;
      assert.equal(rows.size, 1);
      order.push("released");
    },
  });
  const first = game.dispose();
  const second = game.dispose().then(() => order.push("finished"));
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(order, []);
  closing.open();
  await Promise.all([first, second]);
  assert.deepEqual(order, ["released", "finished"]);
  assert.equal(game.world.inspect().total, 0);
  assert.equal(game.world.get(id, geometry), undefined);
  assert.equal(rows.size, 0);
  assert.equal(joined.size, 0);
});

test("cleanup failures reach every disposal caller after all component data has been detached", async () => {
  const game = new Game();
  const id = game.world.create();
  game.world.set(id, component("level"), { bytes: new Uint8Array(128) });
  const order: string[] = [];
  game.use({
    name: "assets",
    systems: [],
    dispose() {
      order.push("assets");
    },
  });
  game.use({
    name: "level",
    systems: [],
    dispose() {
      order.push("level");
      throw Error("dispose failed");
    },
  });
  const results = await Promise.allSettled([game.dispose(), game.dispose()]);
  assert.deepEqual(order, ["level", "assets"]);
  for (const result of results) {
    assert.equal(result.status, "rejected");
    assert.ok(result.reason instanceof AggregateError);
  }
  assert.equal(game.world.inspect().total, 0);
});

test("an async unload excludes stepping and a replacement module until cleanup completes", async () => {
  const game = new Game();
  const closing = gate();
  const pending = game
    .use({ name: "scene", systems: [], dispose: () => closing.done })
    .unuse("scene");
  const scene = { name: "scene", systems: [] };
  assert.throws(() => game.use(scene), /unload/);
  await assert.rejects(game.step(), /unload/);
  assert.equal(game.tick, 0);
  closing.open();
  await pending;
  game.use(scene);
  await game.step();
  assert.equal(game.tick, 1);
  await game.dispose();
});

test("game shutdown waits for a pending dependent unload before releasing its owner", async () => {
  const game = new Game();
  const closing = gate();
  const order: string[] = [];
  game.use({
    name: "assets",
    systems: [],
    dispose() {
      order.push("assets");
    },
  });
  game.use({
    name: "level",
    requires: ["assets"],
    systems: [],
    async dispose() {
      await closing.done;
      order.push("level");
    },
  });
  const pending = game.unuse("level");
  const disposing = game.dispose();
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.deepEqual(order, []);
  closing.open();
  await Promise.all([pending, disposing]);
  assert.deepEqual(order, ["level", "assets"]);
});
