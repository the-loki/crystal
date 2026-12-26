import assert from "node:assert/strict";
import { test } from "node:test";
import { Assets } from "@crystal/assets";
import { component, Game } from "@crystal/core";
import { type ParsedGLB, parseGLB } from "@crystal/gltf";
import { Partition, source } from "@crystal/partition";
import { Memory } from "@crystal/resources";
import { fixture } from "../../gltf/test/fixture.ts";

test("Two overlapping cells share parsed geometry, retain distant proxies and release on exit", async () => {
  const memory = new Memory();
  const assets = new Assets<ParsedGLB>({ memory });
  const game = new Game();
  const bytes = fixture().build();
  const model = component<ParsedGLB>("model");
  let reads = 0;
  assets.register("arch", {
    staging: { ram: bytes.byteLength },
    load({ memory }) {
      reads++;
      return parseGLB(bytes, { memory });
    },
    dispose(value) {
      value.destroy();
    },
  });
  const cells = new Partition({
    memory,
    cellSize: 16,
    cells: [
      { id: "left", x: 0, z: 0 },
      { id: "right", x: 1, z: 0 },
    ],
    load: (_, signal) => assets.acquire("arch", signal),
    activate({ create, world }, lease) {
      world.set(create(), model, lease.value);
    },
    release(lease) {
      lease.release();
    },
  });
  const { world } = game;
  world.set(world.create(), source, { x: 16, z: 1, radius: 0, target: "active" });
  game.use(assets).use(cells);
  await game.step();
  await cells.settle();
  assert.equal(world.query(model).size, 0);
  assert.equal(cells.proxies().length, 2);
  await game.step();
  assert.equal(reads, 1);
  assert.equal(assets.stats().leases, 2);
  const models: ParsedGLB[] = [];
  world.query(model).each((_, data) => models.push(data));
  assert.equal(models.length, 2);
  assert.equal(models[0], models[1]);
  assert.equal(models[0].primitives.length, 1);
  const { used, peak } = memory.usage().ram;
  assert.ok(used > 0 && peak >= used + bytes.byteLength);
  world.singleton(source).x = 23;
  await game.step();
  assert.equal(assets.stats().leases, 1);
  assert.equal(memory.usage().ram.used, used);
  world.singleton(source).x = 80;
  await game.step();
  assert.equal(memory.status().count, 0);
  assert.equal(models[0].primitives.length, 0);
  await game.dispose();
});

test("Invalid GLB bytes do not leave staging or import allocations after an explicit retry", async () => {
  const memory = new Memory();
  const assets = new Assets<ParsedGLB>({ memory });
  const f = fixture();
  f.doc.extensionsRequired = ["EXT_unsupported"];
  assets.register("arch", {
    staging: { ram: 4096 },
    load: ({ memory }) => parseGLB(f.build(), { memory }),
    dispose: (item) => item.destroy(),
  });
  await assert.rejects(assets.acquire("arch"), /extension/i);
  assert.equal(memory.status().count, 0);
  delete f.doc.extensionsRequired;
  assert.equal(assets.retry("arch"), true);
  await assets.settle();
  const view = await assets.acquire("arch");
  assert.ok(view.value.primitives.length);
  assert.equal(assets.list().items[0].attempts, 2);
  assert.equal(assets.release("arch"), true);
  view.release();
  assert.equal(memory.status().count, 0);
  assets.dispose();
});

test("a shared asset budget shortage recovers after a neighbor leaves without crossing the target twice", async () => {
  const memory = new Memory({ ram: 64 }),
    game = new Game();
  const registry = new Assets<string>({ memory });
  const blocks = [
    { id: "left", x: 0, z: 0 },
    { id: "right", x: 1, z: 0 },
  ];
  for (const { id } of blocks) registry.register(id, { resident: { ram: 64 }, load: () => id });
  const occupied = component<string>("block");
  const partition = new Partition({
    memory,
    cellSize: 16,
    cells: blocks,
    load: ({ id }, signal) => registry.acquire(id, signal),
    activate({ world, create }, lease) {
      world.set(create(), occupied, lease.value);
    },
    release(lease) {
      lease.release();
    },
  });
  const { world } = game;
  world.set(world.create(), source, { x: 16, z: 1, radius: 0, target: "active" });
  game.use(registry).use(partition);
  try {
    await game.step();
    await partition.settle();
    await game.step();
    assert.equal(world.singleton(occupied), "left");
    assert.equal(partition.stats().failed, 0);
    assert.equal(partition.stats().blocked, 1);
    world.singleton(source).x = 20;
    await game.step();
    await partition.settle();
    await game.step();
    assert.equal(world.singleton(occupied), "right");
    assert.equal(memory.status().ram.used, 64);
    assert.equal(registry.stats().leases, 1);
  } finally {
    await game.dispose();
  }
  assert.equal(memory.status().count, 0);
});

test("late results of an aborted shared cell request release staging, resident and cell RAM once", async () => {
  const memory = new Memory({ ram: 64 }),
    game = new Game();
  const registry = new Assets<string>({ memory });
  let activated = 0;
  let finish: (value: string) => void = () => assert.fail("Loading never began");
  const released: string[] = [];
  registry.register("bridge", {
    staging: { ram: 12 },
    resident: { ram: 32 },
    load: () =>
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
    dispose(value) {
      released.push(value);
    },
  });
  const partition = new Partition({
    memory,
    cellSize: 16,
    cells: [
      { id: "left", x: 0, z: 0, ram: 10 },
      { id: "right", x: 1, z: 0, ram: 10 },
    ],
    load: (_, signal) => registry.acquire("bridge", signal),
    activate() {
      activated++;
    },
    release(lease) {
      lease.release();
    },
  });
  game.world.set(game.world.create(), source, { x: 16, z: 1, radius: 0, target: "active" });
  game.use(registry).use(partition);
  await game.step();
  assert.equal(memory.status().ram.used, 64);
  await game.dispose();
  await partition.settle();
  assert.equal(memory.status().ram.used, 44);
  finish("old bridge");
  await registry.settle();
  assert.deepEqual(released, ["old bridge"]);
  assert.equal(activated, 0);
  assert.equal(memory.status().count, 0);
  assert.equal(registry.stats().registered, 0);
  assert.equal(game.world.inspect().total, 0);
});
