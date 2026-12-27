import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { World } from "@crystal/core";
import { volumeOperations } from "../src/agent.ts";
import { Volumes, volume } from "../src/index.ts";

test("scoped diagnostics inspect resolved geometry and post contributors without custom gameplay data", async () => {
  const world = new World(),
    zones = new Volumes(world);
  world.set(world.create(), volume, {
    shape: { type: "sphere", center: [1, 2, 3], radius: 1 },
    blendRadius: 2,
    priority: 2,
    post: { bloom: 1 },
    params: { privateCount: 5 },
  });
  world.set(world.create(), volume, { shape: { type: "global" }, post: { bloom: 0.25 } });
  zones.sync();
  const catalog = new Catalog();
  const release = catalog.install(volumeOperations(zones));
  const reader = catalog.connect(["read"]),
    debug = catalog.connect(["debug"]);
  assert.equal((await reader.invoke("volumes.stats")).ok, true);
  assert.equal((await reader.invoke("volumes.list")).ok, false);
  const page = await debug.invoke("volumes.list", { after: 1, limit: 1 });
  assert.ok(page.ok);
  assert.equal(JSON.stringify(page.value).includes("privateCount"), false);
  assert.match(JSON.stringify(page.value), /sphere/);
  const at = await debug.invoke("volumes.sample", { position: [3, 2, 3] });
  assert.ok(at.ok);
  const data = at.value as {
    post: { bloom: number };
    contributors: { id: number; weight: number }[];
  };
  assert.equal(data.post.bloom, 0.625);
  assert.deepEqual(data.contributors, [
    { id: 2, weight: 1 },
    { id: 1, weight: 0.5 },
  ]);
  assert.equal(JSON.stringify(at).includes("privateCount"), false);
  assert.equal((await debug.invoke("volumes.sample", { position: [0, 0] })).ok, false);
  release();
  assert.equal((await debug.invoke("volumes.list")).ok, false);
  zones.dispose();
});
