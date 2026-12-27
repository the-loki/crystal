import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Memory } from "@crystal/resources";
import { Assets } from "@crystal/resources/assets";
import { assetOperations } from "@crystal/resources/assets/agent";

test("Diagnostics are paged and write controls require an explicit allowlist and permission", async () => {
  const assets = new Assets<string>({ memory: new Memory() });
  for (const id of ["poster", "map", "private"])
    assets.register(id, { load: () => "asset payload" });
  const catalog = new Catalog();
  const agent = catalog.connect(["read", "debug", "write"]);
  const viewer = catalog.connect(["read"]);
  const remove = catalog.install(assetOperations(assets));
  assert.equal((await agent.invoke("assets.prefetch", { id: "poster" })).ok, false);
  assert.equal((await viewer.invoke("assets.stats")).ok, true);
  assert.equal((await viewer.invoke("assets.list")).ok, false);
  remove();
  const uninstall = catalog.install(assetOperations(assets, ["poster", "map"]));
  assert.equal((await viewer.invoke("assets.prefetch", { id: "poster" })).ok, false);
  assert.equal((await agent.invoke("assets.prefetch", { id: "private" })).ok, false);
  assert.equal((await agent.invoke("assets.prefetch", { id: "/remote.glb" })).ok, false);
  assert.equal(
    (await agent.invoke("assets.prefetch", { id: "poster", url: "override" })).ok,
    false,
  );
  assert.equal((await agent.invoke("assets.list", { limit: 129 })).ok, false);
  const next = await agent.invoke("assets.list", { after: 1, limit: 1 });
  assert.ok(next.ok);
  assert.deepEqual(next.value, assets.list({ after: 1, limit: 1 }));
  assert.equal(JSON.stringify(next.value).includes("payload"), false);
  uninstall();
  assert.equal((await agent.invoke("assets.stats")).ok, false);
  assets.dispose();
});

test("An operator can retry a failed warmup and release only its own reference", async () => {
  const memory = new Memory();
  const assets = new Assets<number>({ memory });
  let calls = 0;
  assets.register("pier", {
    resident: { ram: 8 },
    load() {
      if (!calls++) throw Error("secret/path.glb");
      return 5;
    },
  });
  const catalog = new Catalog();
  const agent = catalog.connect(["debug", "write"]);
  const remove = catalog.install(assetOperations(assets, ["pier"]));
  async function call(op: string) {
    const reply = await agent.invoke(`assets.${op}`, { id: "pier" });
    assert.ok(reply.ok);
    return reply.value;
  }
  assert.deepEqual(await call("retry"), { changed: false });
  assert.deepEqual(await call("prefetch"), { changed: true });
  await assets.settle();
  const page = await agent.invoke("assets.list", {});
  assert.equal(JSON.stringify(page).includes("secret"), false);
  assert.equal(assets.stats().failed, 1);
  assert.equal(memory.status().count, 0);
  assert.deepEqual(await call("retry"), { changed: true });
  await assets.settle();
  assert.deepEqual(await call("prefetch"), { changed: false });
  assert.equal(assets.stats().prefetched, 1);
  const consumer = await assets.acquire("pier");
  assert.equal(assets.stats().leases, 2);
  assert.deepEqual(await call("release"), { changed: true });
  assert.deepEqual(await call("release"), { changed: false });
  assert.equal(consumer.value, 5);
  assert.equal(memory.status().ram.used, 8);
  consumer.release();
  assert.equal(memory.status().count, 0);
  remove();
  assets.dispose();
});

test("Releasing a queued warmup does not cancel a joined reader and shutdown drops unused pins", async () => {
  const memory = new Memory();
  const assets = new Assets<string>({ memory });
  assets.register("port", {
    resident: { ram: 4 },
    load({ signal }) {
      assert.ok(!signal.aborted);
      return "deck";
    },
  });
  assert.equal(assets.prefetch("port"), true);
  const reader = assets.acquire("port");
  assert.equal(assets.release("port"), true);
  const lease = await reader;
  assert.equal(assets.prefetch("port"), true);
  lease.release();
  assert.equal(memory.status().ram.pinned, 4);
  assets.dispose();
  assert.equal(memory.status().count, 0);
});
