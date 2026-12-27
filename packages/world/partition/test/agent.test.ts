import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Memory } from "@crystal/resources";
import { partitionOperations } from "../src/agent.ts";
import { cameraRelative, Partition } from "../src/index.ts";

test("Read-only summaries and paged diagnostics use the existing operation catalog", async () => {
  const stream = new Partition({
    cellSize: 8,
    cells: [
      { id: "b", x: 0, z: -2 },
      { id: "a", x: 0, z: -1 },
    ],
    memory: new Memory(),
    load: () => 1,
    activate() {},
  });
  const catalog = new Catalog();
  const remove = catalog.install(partitionOperations(stream));
  const reader = catalog.connect(["read"]);
  const agent = catalog.connect(["debug"]);
  assert.equal((await reader.invoke("partition.stats", {})).ok, true);
  assert.equal((await reader.invoke("partition.list", {})).ok, false);
  const result = await agent.invoke("partition.list", { after: 1, limit: 1 });
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value, stream.list({ after: 1, limit: 1 }));
  assert.equal((await agent.invoke("partition.list", { limit: 200 })).ok, false);
  remove();
  assert.equal((await agent.invoke("partition.list", {})).ok, false);
  stream.dispose();
});

test("Grid origins stay camera-relative until conversion to float32", () => {
  const origin = cameraRelative({ x: -100000, z: 100000 }, 1024, [-102400000.5, 3, 102400000.25]);
  assert.deepEqual(origin, [0.5, -3, -0.25]);
});

test("Diagnostics omit host data attached to cell records", () => {
  const cell = { id: "harbor", x: 0, z: 0, payload: new Float32Array(2048), onLoad() {} };
  const stream = new Partition({
    cellSize: 8,
    cells: [cell],
    memory: new Memory(),
    load: () => 1,
    activate() {},
  });
  const [row] = stream.list().items;
  assert.ok(!("payload" in row));
  assert.ok(!("onLoad" in row));
  assert.doesNotThrow(() => structuredClone(row));
  stream.dispose();
});
