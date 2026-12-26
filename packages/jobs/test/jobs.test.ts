import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import { component, Game, type Optional } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { Jobs } from "../src/index.ts";

const url = new URL("https://scene.test/bake.js");
class Port {
  static all: Port[] = [];
  stopped = false;
  packets: { id: number; input: unknown }[] = [];
  onmessage: Optional<(event: { data: unknown }) => void>;
  onerror: Optional<(event: ErrorEvent) => void>;
  constructor() {
    Port.all.push(this);
  }
  postMessage(packet: unknown, transfer: ArrayBuffer[]) {
    this.packets.push(structuredClone(packet, { transfer }) as { id: number; input: unknown });
  }
  reply(value: unknown) {
    this.onmessage?.({ data: { id: this.packets.at(-1)?.id, value } });
  }
  terminate() {
    this.stopped = true;
  }
}

function setup(t: TestContext, ram = 1024) {
  Port.all = [];
  Object.defineProperties(globalThis, {
    Worker: { configurable: true, value: Port },
    location: { configurable: true, value: url },
  });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "location");
    Reflect.deleteProperty(globalThis, "Worker");
  });
  const memory = new Memory({ ram });
  const config = { url, memory, workerBytes: 64, workers: 2, maxQueue: 1 };
  return { memory, config, ports: Port.all };
}

test("lazy workers snapshot queued inputs immediately and preserve stable IDs across completion order", async (t) => {
  const { memory, config, ports } = setup(t);
  const pool = new Jobs<unknown, string>(config);
  t.after(() => pool.dispose());
  assert.equal(ports.length, 0);
  const a = pool.run("first"),
    b = pool.run("second");
  const bytes = new Uint8Array([1, 2, 3]);
  const payload = { x: 1, bytes };
  const c = pool.run(payload, { transfer: [bytes.buffer], bytes: 8 });
  assert.equal(bytes.byteLength, 0);
  payload.x = 2;
  assert.equal(ports.length, 2);
  assert.equal(pool.stats().running, 2);
  assert.equal(pool.stats().queued, 1);
  assert.equal(memory.status().ram.used, 139);
  const fourth = new Uint8Array(2);
  await assert.rejects(pool.run(fourth, { transfer: [fourth.buffer] }), /queue/i);
  assert.equal(fourth.byteLength, 2);
  ports[1].reply("B");
  assert.deepEqual(ports[1].packets[1].input, { x: 1, bytes: new Uint8Array([1, 2, 3]) });
  ports[1].reply("C");
  ports[0].reply("A");
  assert.deepEqual(await Promise.all([a, b, c]), [
    { id: 1, value: "A" },
    { id: 2, value: "B" },
    { id: 3, value: "C" },
  ]);
  assert.equal(pool.stats().completed, 3);
  assert.equal(memory.status().ram.used, 128);
  pool.trim();
  assert.equal(memory.status().ram.used, 0);
  assert.ok(ports.every((port) => port.stopped));
});

test("admission rejects invalid URLs, costs, invalid transfers and canceled signals before taking ownership", async (t) => {
  const { memory, config, ports } = setup(t, 69);
  for (const bad of [
    "data:text/javascript,",
    "https://other.test/a.js",
    "blob:https://scene.test/custom",
    "https://user@scene.test/a",
  ]) {
    assert.throws(() => new Jobs({ ...config, url: new URL(bad) }), /URL/);
  }
  for (const bad of [
    { workers: 0 },
    { workers: 33 },
    { maxQueue: -1 },
    { workerBytes: NaN },
    { timeoutMs: 0 },
  ]) {
    assert.throws(() => new Jobs({ ...config, ...bad }), RangeError);
  }
  const pool = new Jobs<unknown, string>(config);
  t.after(() => pool.dispose());
  const bytes = new Uint8Array(4),
    transfer = [bytes.buffer];
  await assert.rejects(pool.run(bytes, { transfer, bytes: 2 }), { name: "BudgetError" });
  await assert.rejects(pool.run(bytes, { transfer, bytes: -1 }), RangeError);
  await assert.rejects(pool.run(bytes, { transfer, signal: AbortSignal.abort() }), {
    name: "AbortError",
  });
  await assert.rejects(pool.run({ bytes, invalid: () => {} }, { transfer }), {
    name: "DataCloneError",
  });
  assert.equal(bytes.byteLength, 4);
  assert.equal(ports.length, 0);
  assert.equal(memory.status().count, 0);
});

test("queued cancellation spares another task, running cancellation replaces the worker and ignores old replies", async (t) => {
  const { memory, config, ports } = setup(t);
  const pool = new Jobs({ ...config, workers: 1 });
  t.after(() => pool.dispose());
  const running = new AbortController(),
    queued = new AbortController();
  const first = pool.run("a", { signal: running.signal });
  const data = new Uint8Array(8);
  const second = pool.run(data, { transfer: [data.buffer], signal: queued.signal });
  queued.abort();
  await assert.rejects(second, { name: "AbortError" });
  assert.equal(data.byteLength, 0);
  assert.equal(memory.status().ram.used, 64);
  assert.equal(ports[0].stopped, false);
  const next = pool.run("b");
  const old = ports[0].onmessage;
  running.abort();
  await assert.rejects(first, { name: "AbortError" });
  assert.equal(ports[0].stopped, true);
  old?.({ data: { id: 1, value: "late" } });
  ports[1].reply("current");
  assert.deepEqual(await next, { id: 3, value: "current" });
  assert.equal(pool.stats().canceled, 2);
});

test("timeouts cover waiting and running work, malformed replies do not poison the next worker", async (t) => {
  const { config, ports } = setup(t);
  const pool = new Jobs({ ...config, workers: 1 });
  t.after(() => pool.dispose());
  const busy = pool.run("slow", { timeoutMs: 150 });
  const waiting = pool.run("wait", { timeoutMs: 10 });
  await assert.rejects(waiting, { name: "TimeoutError" });
  assert.equal(ports[0].stopped, false);
  await assert.rejects(busy, { name: "TimeoutError" });
  assert.equal(ports[0].stopped, true);
  const broken = pool.run("broken");
  ports[1].onmessage?.({ data: { id: 100, value: 1 } });
  await assert.rejects(broken, /reply/);
  const next = pool.run("fresh");
  ports[2].reply(9);
  assert.equal((await next).value, 9);
  assert.equal(pool.stats().failed, 1);
  assert.equal(pool.stats().timedOut, 2);
});

test("game disposal rejects all outstanding jobs, releases budgets and never starts waiting tasks", async (t) => {
  const { config, memory, ports } = setup(t);
  const pool = new Jobs({ ...config, workers: 1 });
  const game = new Game().use(pool);
  const results = Promise.allSettled([
    pool.run("current", { bytes: 10 }),
    pool.run("queued", { bytes: 20 }),
  ]);
  await game.dispose();
  pool.dispose();
  for (const result of await results) assert.equal(result.status, "rejected");
  assert.equal(memory.status().count, 0);
  assert.equal(ports.length, 1);
  assert.ok(ports[0].stopped);
  assert.equal(pool.stats().queued, 0);
  await assert.rejects(pool.run("late"), /disposed/);
});

test("admission charges aliased typed views once, and refuses shared, repeated or unrelated transfers", async (t) => {
  const { memory, config, ports } = setup(t, 128);
  const pool = new Jobs(config);
  t.after(() => pool.dispose());
  const buffer = new Uint8Array(64);
  const repeated = [buffer.buffer, buffer.buffer];
  await assert.rejects(pool.run(buffer, { transfer: repeated }), /duplicate/i);
  await assert.rejects(pool.run("other", { transfer: [buffer.buffer] }), /input/i);
  await assert.rejects(pool.run({ value: new Uint8Array(new SharedArrayBuffer(8)) }), /shared/i);
  assert.equal(buffer.byteLength, 64);
  const received = pool.run([buffer.subarray(0, 4), buffer.subarray(2)]);
  assert.equal(memory.status().ram.used, 128);
  assert.equal(buffer.byteLength, 64);
  ports[0].reply(true);
  await received;
  assert.equal(memory.status().ram.used, 64);
});

test("idle workers release RAM automatically and a new submission revives the pool", async (t) => {
  const { ports, config, memory } = setup(t);
  const pool = new Jobs({ ...config, idleMs: 5 });
  t.after(() => pool.dispose());
  const first = pool.run(1);
  ports[0].reply(2);
  await first;
  const again = pool.run(2);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(ports.length, 1);
  assert.equal(ports[0].stopped, false);
  ports[0].reply(3);
  await again;
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(memory.status().count, 0);
  assert.equal(pool.stats().workers, 0);
  const next = pool.run(3);
  ports[1].reply(4);
  assert.equal((await next).value, 4);
});

test("a script startup error retires the slot and gives pending jobs a fresh worker", async (t) => {
  const { ports, config, memory } = setup(t);
  const pool = new Jobs({ ...config, workers: 1 });
  t.after(() => pool.dispose());
  const first = pool.run(1),
    next = pool.run(2);
  ports[0].onerror?.({ preventDefault() {}, message: "module startup" } as ErrorEvent);
  await assert.rejects(first, /module startup/);
  assert.equal(ports[0].stopped, true);
  ports[1].reply(3);
  assert.equal((await next).value, 3);
  assert.equal(memory.status().ram.used, 64);
});

test("the fixed step and replay merge results in submission order even with opposite completion order", async (t) => {
  const { config, ports } = setup(t);
  const scores = component<number[]>("scores");
  function level() {
    const pool = new Jobs<number, number>(config);
    const game = new Game<number>();
    game.world.set(game.world.create(), scores, []);
    return game.use(pool).use({
      name: "tally",
      requires: ["jobs"],
      systems: [
        {
          phase: "update",
          async run({ inputs, world }) {
            const rows = await Promise.all(inputs.map((value) => pool.run(value)));
            for (const row of rows) world.singleton(scores).push(row.value);
          },
        },
      ],
    });
  }
  const live = level(),
    playback = level();
  try {
    const finish = live.record();
    live.send(2);
    live.send(4);
    const pending = live.step();
    ports[1].reply(16);
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(live.tick, 0);
    assert.deepEqual(live.world.singleton(scores), []);
    ports[0].reply(4);
    await pending;
    const replay = playback.replay(finish());
    ports[2].reply(4);
    ports[3].reply(16);
    await replay;
    assert.deepEqual(live.world.singleton(scores), [4, 16]);
    assert.deepEqual(playback.world.singleton(scores), live.world.singleton(scores));
  } finally {
    await Promise.all([live.dispose(), playback.dispose()]);
  }
});
