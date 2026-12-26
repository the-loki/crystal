import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog, inputCommand, inspectComponent, schema as s } from "@crystal/agent";
import { component, Game, World } from "@crystal/core";

test("A component operation projects only requested entities and disappears on unload", async () => {
  const world = new World();
  const stats = component<{ privateName: string; score: { points: number }; draw(): void }>(
    "stats",
  );
  const player = world.create(),
    missing = world.create(),
    enemy = world.create();
  const score = { points: 12 };
  world.set(player, stats, { privateName: "local", score, draw() {} });
  world.set(enemy, stats, { privateName: "secret", score: { points: 28 }, draw() {} });
  const catalog = new Catalog();
  const reader = catalog.connect(["read"]);
  const writer = catalog.connect(["write", "debug"]);
  const calls: number[] = [];
  const id = "team.score";
  const args = { entities: [player, missing] };
  const unload = catalog.install([
    inspectComponent(world, stats, {
      id,
      summary: "Read selected players' scores",
      project: (row, entity) => {
        calls.push(entity);
        return row.score;
      },
    }),
  ]);
  assert.ok(reader.describe(id).ok);
  assert.equal(writer.describe(id).ok, false);
  assert.equal((await writer.invoke(id, args)).ok, false);
  for (const bad of [
    {},
    { entities: [0] },
    { entities: [] },
    { entities: Array(65).fill(player) },
    { ...args, path: "privateName" },
    { ...args, project: "draw()" },
  ]) {
    const result = await reader.invoke(id, bad);
    assert.ok(!result.ok && result.error.code === "INVALID_ARGUMENT");
  }
  assert.deepEqual(calls, []);
  const result = await reader.invoke(id, args);
  assert.ok(result.ok);
  const expected = [
    { id: player, value: { points: 12 } },
    { id: missing, missing: true },
  ];
  assert.deepEqual(result.value, expected);
  assert.deepEqual(calls, [player]);
  score.points = 48;
  assert.deepEqual(result.value, expected);
  assert.deepEqual(await reader.invoke(id, { entities: [player] }), {
    ok: true,
    value: [{ id: player, value: { points: 48 } }],
  });
  world.destroy(player);
  assert.deepEqual(await reader.invoke(id, { entities: [player] }), {
    ok: true,
    value: [{ id: player, missing: true }],
  });
  unload();
  assert.equal(reader.describe(id).ok, false);
  assert.equal((await reader.invoke(id, args)).ok, false);
});

test("An input command validates before enqueueing and follows recorded input order", async () => {
  type Input = { type: "award"; amount: number };
  const game = new Game<Input>();
  const score = component<number>("score");
  const id = game.world.create();
  game.world.set(id, score, 1);
  game.use({
    name: "awards",
    systems: [
      {
        phase: "update",
        run({ world, inputs }) {
          for (const input of inputs) world.set(id, score, world.singleton(score) + input.amount);
        },
      },
    ],
  });
  const finish = game.record();
  const catalog = new Catalog();
  const grant = "awards.grant";
  const unload = catalog.install([
    inputCommand(game, {
      id: grant,
      summary: "Request an award on the next update",
      input: s.object({ points: s.integer({ minimum: 1, maximum: 10 }) }),
      command: ({ points }) => ({ type: "award", amount: points }),
    }),
  ]);
  const reader = catalog.connect(["read", "debug"]);
  const writer = catalog.connect(["write"]);
  assert.equal((await reader.invoke(grant, { points: 5 })).ok, false);
  for (const args of [
    { points: 0 },
    { points: 11 },
    { points: "2" },
    { points: 2.5 },
    { points: 3, edit: "score" },
  ]) {
    const r = await writer.invoke(grant, args);
    assert.ok(!r.ok && r.error.code === "INVALID_ARGUMENT");
  }
  assert.equal(game.inspect().pending, 0);
  game.send({ type: "award", amount: 2 });
  assert.deepEqual(await writer.invoke(grant, { points: 4 }), {
    ok: true,
    value: { queued: true },
  });
  assert.equal(game.world.singleton(score), 1);
  await game.step();
  assert.equal(game.world.singleton(score), 7);
  const tape = finish();
  assert.deepEqual(tape.events, [
    {
      tick: 1,
      inputs: [
        { type: "award", amount: 2 },
        { type: "award", amount: 4 },
      ],
    },
  ]);
  unload();
  assert.equal((await writer.invoke(grant, { points: 5 })).ok, false);
  await game.dispose();
});

test("Input commands report declined live input during a loaded replay", async () => {
  const game = new Game<string>();
  game.loadReplay({ seed: 1, hz: 60, events: [], plugins: [], endTick: 1 });
  const catalog = new Catalog();
  catalog.install([
    inputCommand(game, {
      id: "trial.jump",
      summary: "Jump on the next step",
      input: s.object({}),
      command: () => "jump",
    }),
  ]);
  const agent = catalog.connect(["write"]);
  assert.deepEqual(await agent.invoke("trial.jump"), { ok: true, value: { queued: false } });
  assert.equal(game.inspect().pending, 0);
  await game.step();
  assert.deepEqual(await agent.invoke("trial.jump"), { ok: true, value: { queued: true } });
  await game.dispose();
});

test("A present tag with no payload still has a projection", async () => {
  const world = new World();
  const alive = component<void>("alive");
  const player = world.create();
  const enemy = world.create();
  world.set(player, alive, undefined);
  const catalog = new Catalog();
  catalog.install([
    inspectComponent(world, alive, {
      id: "alive.tag",
      summary: "Inspect the active tag",
      project: () => true,
    }),
  ]);
  const reader = catalog.connect(["read"]);
  assert.deepEqual(await reader.invoke("alive.tag", { entities: [player, enemy] }), {
    ok: true,
    value: [
      { id: player, value: true },
      { id: enemy, missing: true },
    ],
  });
});

test("Probing an absent component leaves no store behind after its module unloads", async () => {
  const world = new World();
  const player = world.create();
  const catalog = new Catalog();
  const reader = catalog.connect(["read"]);
  const id = "team.badge";
  const unload = catalog.install([
    inspectComponent(world, component<string>("badge"), {
      id,
      summary: "Read a badge",
      project: (badge) => badge,
    }),
  ]);
  assert.deepEqual(await reader.invoke(id, { entities: [player] }), {
    ok: true,
    value: [{ id: player, missing: true }],
  });
  unload();
  const badge = component<string>("badge");
  world.set(player, badge, "winner");
  assert.equal(world.get(player, badge), "winner");
});
