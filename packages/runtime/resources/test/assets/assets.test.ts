import assert from "node:assert/strict";
import { test } from "node:test";
import { BudgetError, Memory } from "@crystal/resources";
import { Assets } from "@crystal/resources/assets";

function deferred<T>() {
  let complete: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    complete = resolve;
  });
  return { promise, complete };
}

test("Concurrent readers share one load, one temporary peak and one retained resource", async () => {
  const memory = new Memory({ ram: 12, vram: 8 });
  const assets = new Assets<Uint8Array>({ memory });
  let reads = 0,
    destroys = 0;
  const gate = deferred<Uint8Array>();
  assets.register("model", {
    staging: { ram: 8 },
    resident: { ram: 4, vram: 8 },
    load({ memory: pool, signal, id }) {
      assert.equal(pool, memory);
      assert.equal(id, "model");
      assert.equal(signal.aborted, false);
      reads++;
      return gate.promise;
    },
    dispose() {
      destroys++;
    },
  });
  const a = assets.acquire("model");
  const b = assets.acquire("model");
  await Promise.resolve();
  assert.equal(reads, 1);
  assert.equal(memory.status().ram.pinned, 12);
  assert.equal(assets.stats().waiting, 2);
  gate.complete(new Uint8Array([1, 2, 3, 4]));
  const [first, second] = await Promise.all([a, b]);
  assert.equal(first.value, second.value);
  assert.equal(memory.status().ram.pinned, 4);
  assert.equal(memory.status().vram.pinned, 8);
  const third = await assets.acquire("model");
  first.release();
  first.release();
  assert.throws(() => first.value, /released/);
  assert.equal(assets.stats().leases, 2);
  assert.equal(destroys, 0);
  second.release();
  assert.equal(third.value[1], 2);
  third.release();
  assert.equal(reads, 1);
  assert.equal(destroys, 1);
  assert.equal(memory.status().count, 0);
  assert.equal(memory.status().ram.peak, 12);
  assets.dispose();
});

test("The last pending tenant aborts the source and a late result cannot fulfill a new request", async () => {
  const memory = new Memory({ ram: 32 });
  const assets = new Assets<number>({ memory });
  const starts: AbortSignal[] = [];
  const jobs = [deferred<number>(), deferred<number>()];
  const freed: number[] = [];
  assets.register("pier", {
    resident: { ram: 16 },
    staging: { ram: 16 },
    load({ signal }) {
      starts.push(signal);
      return jobs[starts.length - 1].promise;
    },
    dispose(value) {
      freed.push(value);
    },
  });
  const a = new AbortController(),
    b = new AbortController();
  const first = assets.acquire("pier", a.signal);
  const other = assets.acquire("pier", b.signal);
  await Promise.resolve();
  a.abort();
  await assert.rejects(first, { name: "AbortError" });
  assert.equal(starts[0].aborted, false);
  b.abort();
  await assert.rejects(other, { name: "AbortError" });
  assert.equal(starts[0].aborted, true);
  assert.equal(memory.status().ram.pinned, 32);
  const replacement = assets.acquire("pier");
  jobs[0].complete(1);
  jobs[1].complete(2);
  const third = await replacement;
  assert.equal(third.value, 2);
  assert.equal(starts.length, 2);
  assert.deepEqual(freed, [1]);
  assert.equal(memory.status().ram.pinned, 16);
  third.release();
  await assets.settle();
  assert.deepEqual(freed, [1, 2]);
  assert.equal(memory.status().count, 0);
  assets.dispose();
});

test("A bounded FIFO skips canceled requests and counts non-cooperating sources until settled", async () => {
  const memory = new Memory();
  const assets = new Assets<string>({ memory, maxLoads: 1 });
  const jobs = [deferred<string>(), deferred<string>()];
  const started: string[] = [];
  for (const id of ["a", "b", "c"])
    assets.register(id, {
      staging: { ram: 16 },
      load({ id }) {
        started.push(id);
        return jobs[started.length - 1].promise;
      },
    });
  const a = new AbortController(),
    b = new AbortController();
  const first = assets.acquire("a", a.signal);
  const skipped = assets.acquire("b", b.signal);
  const next = assets.acquire("c");
  await Promise.resolve();
  assert.deepEqual(started, ["a"]);
  assert.equal(assets.stats().queued, 2);
  b.abort();
  a.abort();
  await assert.rejects(first, { name: "AbortError" });
  await assert.rejects(skipped, { name: "AbortError" });
  assert.deepEqual(started, ["a"]);
  assert.equal(assets.stats().loading, 1);
  jobs[0].complete("a");
  jobs[1].complete("c");
  const lease = await next;
  assert.equal(lease.value, "c");
  lease.release();
  await assets.settle();
  assert.deepEqual(started, ["a", "c"]);
  assert.equal(memory.status().ram.peak, 16);
  assert.equal(memory.status().count, 0);
  assets.dispose();
});

test("A peak that cannot fit is rejected without invoking the source or evicting reusable cache", async () => {
  const memory = new Memory({ ram: 10 });
  memory
    .asset({ label: "cached", ram: 4, create: () => 1 })
    .acquire()
    .release();
  const assets = new Assets<number>({ memory });
  let called = false;
  assets.register("tower", {
    staging: { ram: 8 },
    resident: { ram: 4 },
    load() {
      called = true;
      return 9;
    },
  });
  await assert.rejects(assets.acquire("tower"), BudgetError);
  assert.equal(called, false);
  assert.equal(assets.list().items[0].failure, "budget");
  assert.equal(memory.status().ram.idle, 4);
  assert.equal(memory.status().evicted.pressure, 0);
  assets.dispose();
  memory.close();
});

test("A failed read rejects every waiter, frees both allocations and allows a fresh attempt", async () => {
  const memory = new Memory();
  const assets = new Assets<number>({ memory });
  let calls = 0;
  assets.register("scene", {
    staging: { ram: 8 },
    resident: { vram: 32 },
    async load() {
      if (!calls++) throw Error("broken GLB");
      return 7;
    },
  });
  await Promise.all(
    [assets.acquire("scene"), assets.acquire("scene")].map((p) => assert.rejects(p, /broken/)),
  );
  assert.equal(memory.status().count, 0);
  assert.equal(assets.stats().failed, 1);
  const item = await assets.acquire("scene");
  assert.equal(item.value, 7);
  assert.equal(calls, 2);
  assert.equal(assets.stats().failed, 0);
  item.release();
  assets.dispose();
  assert.equal(memory.status().count, 0);
});

test("The last release waits on every queue and asynchronous cleanup even on rejection", async () => {
  const memory = new Memory();
  const assets = new Assets<string>({ memory });
  const gpu = deferred<void>(),
    release = deferred<void>();
  let called = false;
  assets.register("banner", {
    resident: { ram: 4, vram: 256 },
    load: () => "banner",
    async dispose() {
      called = true;
      await release.promise;
      throw Error("retirement failed");
    },
  });
  const first = await assets.acquire("banner"),
    second = await assets.acquire("banner");
  first.release(gpu.promise);
  second.release(Promise.reject(Error("device lost")));
  await Promise.resolve();
  assert.equal(called, false);
  assert.equal(memory.status().vram.pending, 256);
  assert.equal(assets.stats().retiring, 1);
  gpu.complete();
  release.complete();
  await assets.settle();
  assert.equal(called, true);
  assert.equal(memory.status().count, 0);
  assert.equal(assets.stats().cleanupErrors, 1);
  assets.dispose();
});

test("Shutdown rejects queued and waiting readers, preserves issued leases and disposes stale values", async () => {
  const memory = new Memory();
  const assets = new Assets<string>({ memory, maxLoads: 1 });
  const gate = deferred<string>();
  const freed: string[] = [];
  for (const name of ["keep", "running", "queued"])
    assets.register(name, {
      resident: { ram: 8 },
      load: ({ id }) => (id === "running" ? gate.promise : id),
      dispose(value) {
        freed.push(value);
      },
    });
  const keep = await assets.acquire("keep");
  const running = assets.acquire("running"),
    queued = assets.acquire("queued");
  await Promise.resolve();
  assets.dispose();
  assets.dispose();
  await assert.rejects(running, /disposed/);
  await assert.rejects(queued, /disposed/);
  await assert.rejects(assets.acquire("keep"), /disposed/);
  assert.equal(keep.value, "keep");
  gate.complete("late");
  await assets.settle();
  assert.deepEqual(freed, ["late"]);
  assert.equal(memory.status().ram.pinned, 8);
  keep.release();
  assert.deepEqual(freed, ["late", "keep"]);
  assert.equal(memory.status().count, 0);
});

test("Invalid declarations, unknown IDs and already aborted callers do not allocate", async () => {
  const memory = new Memory();
  const assets = new Assets<number>({ memory });
  assert.throws(() => new Assets({ memory, maxLoads: 0 }), RangeError);
  assert.throws(() => assets.register(" ", { load: () => 1 }));
  assert.throws(() => assets.register("bad", { staging: { ram: -1 }, load: () => 1 }), RangeError);
  assets.register("one", { resident: { ram: 5 }, load: () => 1 });
  assert.throws(() => assets.register("one", { load: () => 2 }), /duplicate/i);
  await assert.rejects(assets.acquire("missing"), /unknown/i);
  await assert.rejects(assets.acquire("one", AbortSignal.abort()), { name: "AbortError" });
  assert.equal(memory.status().ram.peak, 0);
  assets.dispose();
});

test("Registration accepts class-backed loaders without losing their receiver", async () => {
  class Textures {
    #count = 0;
    load() {
      return ++this.#count;
    }
    dispose() {
      this.#count++;
    }
  }
  const assets = new Assets<number>({ memory: new Memory() });
  assets.register("atlas", new Textures());
  const one = await assets.acquire("atlas");
  assert.equal(one.value, 1);
  one.release();
  const other = await assets.acquire("atlas");
  assert.equal(other.value, 3);
  assets.dispose();
  assert.equal(assets.stats().leases, 1);
  other.release();
  assert.equal(assets.stats().leases, 0);
});

test("A request issued during retirement waits for cleanup before reacquiring", async () => {
  const memory = new Memory({ ram: 4 });
  const assets = new Assets<number>({ memory });
  const cleaned = deferred<void>();
  let calls = 0;
  assets.register("hall", {
    resident: { ram: 4 },
    load: () => ++calls,
    dispose: () => cleaned.promise,
  });
  const first = await assets.acquire("hall");
  first.release();
  const replacement = assets.acquire("hall");
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(memory.status().ram.pending, 4);
  cleaned.complete();
  const next = await replacement;
  assert.equal(next.value, 2);
  next.release();
  await assets.settle();
  assert.equal(memory.status().count, 0);
  assets.dispose();
});

test("Many tenants join distinct content IDs without exceeding the source concurrency limit", async () => {
  const memory = new Memory({ ram: 40 * 8 + 3 * 64 });
  const assets = new Assets<string>({ memory, maxLoads: 3 });
  let concurrent = 0,
    maximum = 0,
    disposed = 0;
  const reads = new Map<string, number>();
  for (let n = 0; n < 40; n++)
    assets.register(`asset/${n}`, {
      staging: { ram: 64 },
      resident: { ram: 8 },
      async load({ id }) {
        reads.set(id, (reads.get(id) ?? 0) + 1);
        concurrent++;
        maximum = Math.max(maximum, concurrent);
        await Promise.resolve();
        concurrent--;
        return id;
      },
      dispose() {
        disposed++;
      },
    });
  const requests = Array.from({ length: 2000 }, (_, i) => {
    const controller = new AbortController();
    const id = `asset/${i % 40}`;
    const request = assets.acquire(id, controller.signal);
    if ((i % 3 === 0 && i > 0) || i === 1999) controller.abort();
    return request.then(
      (lease) => {
        assert.equal(lease.value, id);
        assert.equal(controller.signal.aborted, false);
        return lease;
      },
      (reason) => {
        assert.equal(reason.name, "AbortError");
        assert.equal(controller.signal.aborted, true);
      },
    );
  });
  const leases = await Promise.all(requests);
  assert.equal(reads.size, 40);
  assert.equal(Math.max(...reads.values()), 1);
  assert.equal(maximum, 3);
  assert.equal(assets.stats().leases, 1333);
  assert.equal(assets.stats().canceled, 667);
  for (const lease of leases) lease?.release();
  assert.equal(disposed, 40);
  assert.equal(memory.status().count, 0);
  assert.equal(memory.status().denied, 0);
  assets.dispose();
});
