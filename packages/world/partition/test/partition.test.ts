import assert from "node:assert/strict";
import { test } from "node:test";
import { component, Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { layer, Partition, source } from "../src/index.ts";

const pick = component<{ remaining: number }>("loot");
const street = { id: "street", x: 0, z: 0, ram: 12, vram: 5 };
const warm = { x: 2, z: 2, radius: 1, target: "warm", priority: 9 } as const;
const player = { x: 3, z: 4, radius: 0, target: "active" } as const;

test("Two sources share one request, staged content becomes visible only in a simulation step", async () => {
  const game = new Game();
  const memory = new Memory();
  const { world } = game;
  const first = world.create(),
    second = world.create();
  world.set(first, source, warm);
  const events: string[] = [];
  const stream = new Partition({
    cellSize: 10,
    cells: [street],
    memory,
    load(cell) {
      events.push("load");
      return cell.id;
    },
    activate({ world, create }, id) {
      events.push(id);
      world.set(create(), pick, { remaining: 4 });
    },
    release() {
      events.push("release");
    },
  });
  const seen: number[] = [];
  game.use(stream).use({
    name: "inspect",
    systems: [
      {
        phase: "physics",
        run: () => {
          seen.push(world.query(pick).size);
        },
      },
    ],
  });
  await game.step();
  await stream.settle();
  assert.equal(stream.stats().active, 0);
  assert.equal(memory.status().vram.used, 5);
  await game.step();
  assert.equal(stream.stats().warm, 1);
  assert.deepEqual(
    stream.proxies().map((c) => c.id),
    ["street"],
  );
  world.set(second, source, player);
  await game.step(2);
  assert.equal(stream.stats().active, 1);
  assert.equal(stream.list().items[0].priority, 9);
  assert.deepEqual(stream.proxies(), []);
  assert.deepEqual(events, ["load", "street"]);
  world.destroy(second);
  await game.step();
  assert.equal(stream.stats().warm, 1);
  assert.deepEqual(seen, [0, 0, 1, 1, 0]);
  world.destroy(first);
  await game.step();
  assert.deepEqual(events, ["load", "street", "release"]);
  assert.equal(memory.status().count, 0);
  await game.dispose();
});

test("Layer deactivation saves progress in the same world and re-entry restores it", async () => {
  const game = new Game(),
    world = game.world;
  const progress = component<{ coins: number }>("save");
  const shop = world.create();
  world.set(world.create(), source, player);
  world.set(shop, layer, { name: "night", enabled: false });
  world.set(shop, progress, { coins: 9 });
  const stream = new Partition({
    cellSize: 10,
    cells: [{ ...street, layer: "night" }],
    memory: new Memory(),
    load: () => true,
    activate({ world, create }) {
      world.set(create(), pick, { remaining: world.singleton(progress).coins });
    },
    save({ world }) {
      world.singleton(progress).coins = world.singleton(pick).remaining;
    },
  });
  game.use(stream);
  await game.step(2);
  assert.equal(stream.stats().active, 0);
  assert.deepEqual(stream.proxies(), []);
  world.singleton(layer).enabled = true;
  await game.step(2);
  world.singleton(pick).remaining = 3;
  world.singleton(layer).enabled = false;
  await game.step();
  assert.equal(world.query(pick).size, 0);
  assert.equal(world.singleton(progress).coins, 3);
  world.singleton(layer).enabled = true;
  await game.step(2);
  assert.equal(world.singleton(pick).remaining, 3);
  await game.unuse("partition");
  assert.equal(world.query(pick).size, 0);
  assert.equal(world.singleton(progress).coins, 3);
});

test("Hysteresis keeps the active instance across a boundary until the source exits the larger radius", async () => {
  const game = new Game(),
    world = game.world;
  const id = world.create();
  const activations: number[] = [],
    freed: number[] = [];
  const stream = new Partition({
    cells: [street],
    cellSize: 10,
    hysteresis: 2,
    memory: new Memory(),
    load: () => 11,
    activate({ create }) {
      activations.push(create());
    },
    release(data) {
      freed.push(data);
    },
  });
  game.use(stream);
  world.set(id, source, { ...player, x: 11 });
  await game.step(2);
  assert.equal(stream.stats().cold, 1);
  for (const x of [9, 11.9, 10.1, 9.5, 10.5, 9]) {
    world.set(id, source, { ...player, x });
    await game.step(2);
  }
  assert.equal(activations.length, 1);
  assert.deepEqual(freed, []);
  world.set(id, source, { ...player, x: 12.1 });
  await game.step();
  assert.deepEqual(freed, [11]);
  assert.deepEqual(stream.proxies(), [street]);
  await game.dispose();
});

test("A canceled request can resolve after re-entry or removal without committing to the world", async () => {
  const game = new Game(),
    world = game.world;
  const memory = new Memory({ ram: 24 });
  const id = world.create();
  const requests: { signal: AbortSignal; complete: (n: number) => void }[] = [];
  const active: number[] = [],
    freed: number[] = [];
  const stream = new Partition<number>({
    cells: [street],
    cellSize: 10,
    memory,
    maxLoads: 2,
    load: (_, signal) => new Promise((complete) => requests.push({ signal, complete })),
    activate({ create }, value) {
      active.push(value);
      create();
    },
    release(value) {
      freed.push(value);
    },
  });
  game.use(stream);
  world.set(id, source, player);
  await game.step();
  world.remove(id, source);
  await game.step();
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(memory.status().ram.used, 12);
  world.set(id, source, player);
  await game.step();
  assert.equal(memory.status().ram.used, 24);
  assert.deepEqual(stream.proxies(), [street]);
  requests[1].complete(2);
  await Promise.resolve();
  assert.deepEqual(active, []);
  assert.deepEqual(stream.proxies(), [street]);
  await game.step();
  assert.deepEqual(stream.proxies(), []);
  requests[0].complete(1);
  await stream.settle();
  assert.deepEqual(active, [2]);
  assert.deepEqual(freed, [1]);
  world.remove(id, source);
  await game.step();
  world.set(id, source, player);
  await game.step();
  await game.dispose();
  requests[2].complete(3);
  await stream.settle();
  assert.deepEqual(freed, [1, 2, 3]);
  assert.deepEqual(active, [2]);
  assert.equal(memory.status().count, 0);
});

test("Priority schedules work, stable cell order commits ready results before physics", async () => {
  const memory = new Memory();
  const game = new Game(),
    world = game.world;
  const calls: string[] = [];
  const jobs = new Map<string, (id: string) => void>();
  const cells = ["c", "b", "a"].map((id, x) => ({ ...street, id, x }));
  const stream = new Partition<string>({
    cells,
    cellSize: 10,
    memory,
    maxLoads: 2,
    load: (cell) =>
      new Promise((done) => {
        calls.push(`load ${cell.id}`);
        jobs.set(cell.id, done);
      }),
    activate(_, value) {
      calls.push(`on ${value}`);
    },
  });
  world.set(world.create(), source, { ...player, radius: 35 });
  world.set(world.create(), source, { ...warm, x: 25 });
  world.set(world.create(), source, { ...player, x: 5, priority: 7 });
  game.use(stream);
  await game.step();
  assert.deepEqual(calls, ["load a", "load c"]);
  jobs.get("c")?.("c");
  jobs.get("a")?.("a");
  await stream.settle();
  await game.step();
  assert.deepEqual(calls, ["load a", "load c", "on a", "on c", "load b"]);
  jobs.get("b")?.("b");
  await stream.settle();
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("An arriving player can displace a speculative warm cell under budget pressure", async () => {
  const game = new Game();
  const memory = new Memory({ ram: 12, vram: 5 });
  const stream = new Partition({
    cells: [street, { ...street, id: "port", x: 2 }],
    cellSize: 10,
    memory,
    load: (cell) => cell.id,
    activate({ world, create }) {
      world.set(create(), pick, { remaining: 7 });
    },
  });
  const world = game.world;
  world.set(world.create(), source, warm);
  game.use(stream);
  await game.step(2);
  assert.equal(stream.stats().warm, 1);
  world.set(world.create(), source, { ...player, x: 25 });
  await game.step(2);
  assert.equal(stream.stats().active, 1);
  assert.equal(stream.stats().blocked, 1);
  assert.equal(memory.status().ram.used, 12);
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("A failed installation rolls back owned entities, keeps the proxy and can be retried", async () => {
  const game = new Game(),
    world = game.world,
    memory = new Memory();
  world.set(world.create(), source, player);
  let failed = true;
  let captured = () => -1;
  const stream = new Partition({
    cells: [street],
    cellSize: 10,
    memory,
    load: () => 1,
    activate({ create }) {
      captured = create;
      world.set(create(), pick, { remaining: 5 });
      if (failed) throw Error("Bad install");
    },
  });
  game.use(stream);
  await game.step(2);
  assert.equal(stream.stats().failed, 1);
  assert.equal(stream.proxies().length, 1);
  assert.equal(world.query(pick).size, 0);
  assert.equal(memory.status().count, 0);
  assert.throws(() => captured(), /activation/);
  failed = false;
  assert.equal(stream.retry("street"), true);
  await game.step(2);
  assert.equal(world.query(pick).size, 1);
  assert.throws(() => captured(), /activation/);
  await game.dispose();
});

test("Pending release keeps memory charged until the queue finishes", async () => {
  const memory = new Memory();
  const game = new Game();
  let finish: () => void = () => {};
  const ready = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const stream = new Partition({
    memory,
    cells: [street],
    cellSize: 10,
    load: () => 12,
    activate() {},
    release: () => ready,
  });
  game.world.set(game.world.create(), source, player);
  game.use(stream);
  await game.step(2);
  await game.dispose();
  assert.equal(memory.status().ram.pending, 12);
  finish();
  await stream.settle();
  assert.equal(memory.status().count, 0);
});

test("All cell plans use the source positions at the beginning of the update", async () => {
  const game = new Game(),
    world = game.world;
  const original = world.create();
  world.set(original, source, { ...player });
  const stream = new Partition({
    cellSize: 10,
    cells: [
      { ...street, id: "a" },
      { ...street, id: "b", x: 2 },
    ],
    memory: new Memory(),
    load: (cell) => cell.id,
    activate() {},
    save() {
      world.singleton(source).x = 57;
    },
  });
  game.use(stream);
  await game.step(2);
  world.singleton(source).x = 25;
  await game.step();
  assert.equal(stream.list().items[1].target, "active");
  await game.step();
  assert.equal(stream.stats().cold, 2);
  await game.dispose();
});

test("A cell that cannot fit even after dropping warm resources preserves useful work", async () => {
  const game = new Game(),
    world = game.world;
  const memory = new Memory({ ram: 12 });
  const stream = new Partition({
    cellSize: 10,
    cells: [street, { id: "b", x: 2, z: 0, ram: 13 }],
    memory,
    load: (cell) => cell.id,
    activate() {},
  });
  game.use(stream);
  world.set(world.create(), source, warm);
  await game.step();
  world.set(world.create(), source, { ...player, x: 24 });
  await game.step(3);
  assert.equal(stream.stats().blocked, 1);
  assert.equal(stream.stats().warm, 1);
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("A rejected asset is retried explicitly without leaking the failed reservation", async () => {
  const game = new Game(),
    memory = new Memory();
  let attempt = 0;
  const stream = new Partition({
    cellSize: 10,
    cells: [street],
    memory,
    async load() {
      if (!attempt++) throw Error("not available");
      return 2;
    },
    activate() {},
  });
  game.use(stream);
  game.world.set(game.world.create(), source, player);
  await game.step();
  await stream.settle();
  await game.step();
  assert.equal(stream.list().items[0].error, "Error: not available");
  assert.equal(memory.status().count, 0);
  assert.equal(stream.retry(street.id), true);
  await game.step();
  await stream.settle();
  await game.step();
  assert.equal(stream.stats().active, 1);
  await game.dispose();
});

test("A large blocked neighborhood does not retry thousands of impossible reservations per step", async () => {
  const cells = Array.from({ length: 1024 }, (_, i) => ({
    id: String(i),
    x: i % 32,
    z: Math.floor(i / 32),
    ram: 12,
  }));
  const game = new Game(),
    memory = new Memory({ ram: 12 });
  const stream = new Partition({ cells, cellSize: 10, memory, load: () => true, activate() {} });
  game.world.set(game.world.create(), source, { x: 160, z: 160, target: "active", radius: 500 });
  game.use(stream);
  await game.step(3);
  assert.equal(stream.stats().blocked, 1023);
  assert.ok(memory.status().denied <= 3);
  await game.dispose();
});

test("Shared memory protects external pins and can reclaim an idle asset", async () => {
  const game = new Game();
  const memory = new Memory({ ram: 12, vram: 5 });
  const borrowed = memory.asset({ label: "route", ram: 12, create: () => 0 }).acquire();
  const stream = new Partition({
    cells: [street],
    cellSize: 10,
    memory,
    load: () => 9,
    activate() {},
  });
  game.use(stream);
  game.world.set(game.world.create(), source, player);
  await game.step();
  assert.equal(stream.stats().blocked, 1);
  borrowed.release();
  await game.step(2);
  assert.equal(stream.stats().active, 1);
  assert.equal(memory.status().evicted.pressure, 1);
  await game.dispose();
  assert.equal(memory.status().count, 0);
});

test("Bad manifest coordinates, duplicate IDs and invalid streaming sources fail before loading", async () => {
  const options = {
    cellSize: 8,
    memory: new Memory(),
    load: () => 1,
    activate: () => undefined,
  };
  assert.throws(() => new Partition({ ...options, cells: [street, street] }), /duplicate/);
  assert.throws(() => new Partition({ ...options, cells: [{ ...street, x: 0.5 }] }), RangeError);
  const stream = new Partition({ ...options, cells: [street] });
  const game = new Game();
  game.use(stream);
  game.world.set(game.world.create(), source, { ...player, radius: -1 });
  await assert.rejects(game.step(), RangeError);
  assert.equal(options.memory.status().count, 0);
  await game.dispose();
});

test("Saving and retirement failures surface in diagnostics without abandoning cleanup", async () => {
  const game = new Game(),
    memory = new Memory();
  const stream = new Partition({
    memory,
    cellSize: 10,
    cells: [street],
    load: () => 4,
    activate({ create, world }) {
      world.set(create(), pick, { remaining: 4 });
    },
    save() {
      throw Error("Save failed");
    },
    async release() {
      throw Error("Release failed");
    },
  });
  game.world.set(game.world.create(), source, player);
  game.use(stream);
  await game.step(2);
  stream.dispose();
  assert.match(stream.stats().lastError, /Save failed/);
  assert.equal(game.world.query(pick).size, 0);
  await stream.settle();
  assert.match(stream.stats().lastError, /Release failed/);
  assert.equal(memory.status().count, 0);
  await game.dispose();
});
