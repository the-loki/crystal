import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Memory } from "@crystal/resources";
import { jobOperations } from "../src/agent.ts";
import { Jobs } from "../src/index.ts";

test("agent operations expose only aggregate stats, paged metadata and opt-in ID cancellation", async (t) => {
  const url = new URL("https://example.test/proprietary.js");
  Object.defineProperties(globalThis, {
    location: { value: url, configurable: true },
    Worker: {
      value: class {
        postMessage() {}
        terminate() {}
      },
      configurable: true,
    },
  });
  const pool = new Jobs({ url, memory: new Memory(), workers: 1 });
  t.after(() => {
    pool.dispose();
    Reflect.deleteProperty(globalThis, "location");
    Reflect.deleteProperty(globalThis, "Worker");
  });
  const one = pool.run({ secret: "first" }),
    two = pool.run({ secret: "second" });
  const catalog = new Catalog();
  const remove = catalog.install(jobOperations(pool));
  const observer = catalog.connect(["read"]),
    admin = catalog.connect(["debug", "write"]);
  assert.equal((await observer.invoke("jobs.stats")).ok, true);
  assert.equal((await observer.invoke("jobs.list")).ok, false);
  const page = await admin.invoke("jobs.list", { limit: 1 });
  assert.deepEqual(page, {
    ok: true,
    value: { items: [{ id: 1, state: "running", bytes: 0 }], more: true },
  });
  assert.deepEqual(pool.list({ after: 1 }), {
    items: [{ id: 2, state: "queued", bytes: 0 }],
    more: false,
  });
  assert.equal((await admin.invoke("jobs.cancel", { id: 2 })).ok, false);
  remove();
  catalog.install(jobOperations(pool, { cancel: true }));
  assert.equal((await observer.invoke("jobs.cancel", { id: 2 })).ok, false);
  assert.equal((await admin.invoke("jobs.cancel", { id: 2, url: "other" })).ok, false);
  assert.equal((await admin.invoke("jobs.run", { url: "other" })).ok, false);
  assert.deepEqual(await admin.invoke("jobs.cancel", { id: 2 }), {
    ok: true,
    value: { changed: true },
  });
  assert.deepEqual(await admin.invoke("jobs.cancel", { id: 2 }), {
    ok: true,
    value: { changed: false },
  });
  await assert.rejects(two, { name: "AbortError" });
  pool.dispose();
  await assert.rejects(one, /disposed/);
});
