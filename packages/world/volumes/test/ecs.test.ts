import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, World } from "@crystal/core";
import { multiply, transform, transformPoint } from "@crystal/geometry";
import { Memory } from "@crystal/resources";
import { local, Spatial, spawn } from "@crystal/spatial";
import { crossing, probe, Volumes, volume, volumeDistance } from "../src/index.ts";

const sphere = { type: "sphere", center: [0, 0, 0], radius: 1 } as const;
const box = { type: "box", center: [0, 0, 0], halfExtents: [1, 2, 3] } as const;
const capsule = { type: "capsule", a: [0, -1, 0], b: [0, 1, 0], radius: 0.5 } as const;

test("spatial parents transform all shapes including a reflected oriented box in world units", () => {
  const world = new World(),
    spatial = new Spatial(world);
  const zones = new Volumes(world, { spatial });
  const root = spawn(world, { position: [6, 0, 0], rotation: [0, 0, Math.PI / 2] });
  const shape = spawn(world, { parent: root, position: [0, 2, 0], scale: [-2, 1, 1] });
  world.set(shape, volume, { shape: box, blendRadius: 2, post: { bloom: 1 } });
  const entries = zones.sync();
  assert.ok(Math.abs(volumeDistance(entries[0].shape, [4, 2, 0])) < 1e-6);
  assert.ok(Math.abs(zones.sample([4, 3, 0]).post.bloom - 0.5) < 1e-6);
  world.set(shape, local, { parent: root, scale: 2 });
  world.set(shape, volume, { shape: capsule });
  assert.ok(Math.abs(volumeDistance(zones.sync()[0].shape, [3, 0, 0])) < 1e-6);
  world.set(shape, volume, { shape: sphere });
  assert.equal(volumeDistance(zones.sync()[0].shape, [6, 0, 0]), -2);
  world.destroy(root);
  assert.equal(zones.sync().length, 0);
  zones.dispose();
  assert.equal(world.has(shape, volume), true);
  spatial.sync();
  spatial.dispose();
});

test("nonuniform spheres and sheared spatial boxes fail explicitly", () => {
  const world = new World(),
    zones = new Volumes(world, { spatial: new Spatial(world) });
  const root = spawn(world, { scale: [1, 2, 1] });
  const id = spawn(world, { parent: root, rotation: [0, 0, 0.4] });
  world.set(id, volume, { shape: box });
  assert.throws(() => zones.sync(), /orthogonal/);
  world.set(id, local, { parent: root });
  world.set(id, volume, { shape: sphere });
  assert.throws(() => zones.sync(), /uniform/);
  world.set(id, volume, { shape: capsule });
  assert.throws(() => zones.sync(), /uniform/);
});

test("late phase observers see one deterministic enter or leave at the geometric boundary", async () => {
  const game = new Game<number>(),
    { world } = game;
  const zones = new Volumes(world);
  const id = world.create(),
    actor = world.create();
  world.set(id, volume, { shape: sphere, blendRadius: 5, weight: 0 });
  world.set(actor, probe, { position: [2, 0, 0] });
  const log: string[] = [];
  game.use(zones).use({
    name: "rules",
    requires: ["volumes"],
    systems: [
      {
        phase: "physics",
        run({ inputs }) {
          for (const x of inputs) world.set(actor, probe, { position: [x, 0, 0] });
        },
      },
      {
        phase: "late",
        run({ events, tick }) {
          for (const { value } of events.read(crossing)) {
            assert.equal(value.probe, actor);
            assert.equal(value.volume, id);
            log.push(`${tick}:${value.type}`);
          }
        },
      },
    ],
  });
  await game.step();
  game.send(1);
  await game.step(2);
  world.set(id, volume, { shape: sphere, enabled: false });
  await game.step();
  world.set(id, volume, { shape: sphere });
  zones.sync();
  await game.step();
  world.destroy(actor);
  await game.step();
  assert.deepEqual(log, ["2:enter", "4:leave", "5:enter", "6:leave"]);
  assert.equal(zones.stats().overlaps, 0);
  await game.dispose();
  assert.throws(() => zones.sync(), /disposed/);
});

test("a destroyed volume leaves all spatial probes and releases overlap budgets", async () => {
  const game = new Game(),
    { world } = game,
    memory = new Memory();
  const spatial = new Spatial(world),
    zones = new Volumes(world, { spatial, memory });
  const id = world.create();
  world.set(id, volume, { shape: sphere });
  const far = spawn(world, { position: [10, 0, 0] });
  const a = spawn(world),
    b = spawn(world);
  for (const actor of [far, a, b]) world.set(actor, probe, {});
  world.destroy(far);
  const changes: number[] = [];
  game.use(zones).use({
    name: "rules",
    systems: [
      {
        phase: "late",
        run({ events }) {
          for (const { value } of events.read(crossing))
            changes.push(value.probe * (value.type === "enter" ? 1 : -1));
        },
      },
    ],
  });
  await game.step();
  assert.equal(zones.stats().overlaps, 2);
  assert.ok(memory.status().ram.used > 0);
  world.destroy(id);
  await game.step();
  assert.deepEqual(changes, [a, b, -a, -b]);
  assert.equal(memory.status().count, 0);
  await game.dispose();
  spatial.dispose();
});

test("failed growth preserves the last complete sample and releases reservations on disposal", () => {
  const world = new World(),
    memory = new Memory(),
    zones = new Volumes(world, { memory });
  world.set(world.create(), volume, { shape: sphere, post: { bloom: 0.25 } });
  zones.sync();
  const { limit, used } = memory.status().ram;
  const pin = memory.reserve("external", { ram: limit - used });
  const second = world.create();
  world.set(second, volume, { shape: sphere, post: { bloom: 0.5 } });
  assert.throws(() => zones.sync(), { name: "BudgetError" });
  assert.equal(zones.sample([0, 0, 0]).post.bloom, 0.25);
  pin.release();
  zones.sync();
  assert.equal(zones.sample([0, 0, 0]).post.bloom, 0.5);
  zones.dispose();
  assert.equal(memory.status().count, 0);
});

test("overlap growth stops as soon as the shared budget is full and can retry the same step", async () => {
  const game = new Game(),
    { world } = game,
    memory = new Memory();
  const zones = new Volumes(world, { memory });
  world.set(world.create(), volume, { shape: { type: "global" } });
  zones.sync();
  const { limit, used } = memory.status().ram;
  const pin = memory.reserve("Other assets", { ram: limit - used });
  let visited = 0;
  for (let i = 0; i < 128; i++)
    world.set(world.create(), probe, {
      get position(): [number, number, number] {
        visited++;
        return [0, 0, 0];
      },
    });
  game.use(zones);
  await assert.rejects(game.step(), { name: "BudgetError" });
  assert.equal(visited, 1);
  assert.equal(zones.stats().overlaps, 0);
  assert.equal(game.tick, 0);
  pin.release();
  await game.step();
  assert.equal(zones.stats().overlaps, 128);
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("changes replay with all departures before arrivals even when priority order differs", async () => {
  function setup() {
    const game = new Game<number>(),
      world = game.world;
    const observer = world.create(),
      eventsSeen: string[] = [];
    world.set(observer, probe, {});
    world.set(world.create(), volume, { shape: sphere, priority: 1 });
    world.set(world.create(), volume, { shape: sphere, priority: -1 });
    world.set(world.create(), volume, { shape: { ...sphere, center: [5, 0, 0] } });
    game.use(new Volumes(world)).use({
      name: "proximity",
      systems: [
        {
          phase: "update",
          run({ inputs }) {
            for (const x of inputs) world.set(observer, probe, { position: [x, 0, 0] });
          },
        },
        {
          phase: "late",
          run({ events, tick }) {
            for (const { value } of events.read(crossing))
              eventsSeen.push(`${tick}.${value.type}.${value.volume}`);
          },
        },
      ],
    });
    return { game, eventsSeen };
  }
  const live = setup(),
    replay = setup(),
    stop = live.game.record();
  await live.game.step();
  live.game.send(5);
  await live.game.step();
  await replay.game.replay(stop());
  assert.deepEqual(live.eventsSeen, [
    "1.enter.2",
    "1.enter.3",
    "2.leave.2",
    "2.leave.3",
    "2.enter.4",
  ]);
  assert.deepEqual(replay.eventsSeen, live.eventsSeen);
  await live.game.dispose();
  await replay.game.dispose();
});

test("oriented boxes keep their local frame when composed with each half-turn and a general rotation", () => {
  const world = new World(),
    spatial = new Spatial(world);
  const zones = new Volumes(world, { spatial });
  const id = spawn(world);
  const oriented = { ...box, center: [1, 2, 3], rotation: [0.1, -0.05, 0.03, 1] } as const;
  world.set(id, volume, { shape: oriented });
  for (const rotation of [
    [Math.PI, 0, 0],
    [0, Math.PI, 0],
    [0, 0, Math.PI],
    [0.3, 1.3, 2.2],
  ] as const) {
    world.set(id, local, { rotation, scale: 2 });
    const [row] = zones.sync();
    const parent = transform([0, 0, 0], rotation, 2);
    const model = multiply(parent, transform(oriented.center, oriented.rotation));
    const p = transformPoint(model, [1.3, 0, 0]);
    assert.ok(Math.abs(volumeDistance(row.shape, p) - 0.6) < 1e-5);
  }
  zones.dispose();
  spatial.dispose();
});
