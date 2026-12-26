import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { ForwardPlus, type Light } from "@crystal/lights";
import { lightOperations } from "@crystal/lights/agent";

const lamp = {
  type: "point",
  position: [0, 2, 3],
  color: [1, 0.4, 0.3],
  intensity: 5,
  radius: 8,
} as const;
const cone = {
  ...lamp,
  type: "spot",
  direction: [0, -1, 0],
  innerAngle: 0.3,
  outerAngle: 0.7,
} as const;
test("inspect a bounded page of lamps without allowing scene edits or GPU reads", async () => {
  const lights = new ForwardPlus();
  lights.setLights(Array(100).fill(lamp));
  const catalog = new Catalog();
  catalog.install(lightOperations(lights));
  const agent = catalog.connect(["read", "write"]);
  assert.ok(!agent.describe("lights.set").ok);
  assert.ok(!agent.describe("lights.grid").ok);
  const page = await agent.invoke("lights.list", { offset: 99, limit: 4 });
  assert.ok(page.ok);
  assert.deepEqual(page.value, { total: 100, offset: 99, items: [lamp] });
  assert.ok(!(await agent.invoke("lights.list", { limit: 100 })).ok);
});
test("validate spot cones and the host capacity before replacing or clearing the override", async () => {
  const lights = new ForwardPlus({ maxLights: 2 });
  const catalog = new Catalog();
  const changes: Light[][] = [];
  catalog.install(
    lightOperations(lights, "stage.lights", (items) => {
      changes.push(items ?? []);
      lights.setLights(items ?? [lamp]);
    }),
  );
  const writer = catalog.connect(["write"]);
  const reader = catalog.connect(["read"]);
  assert.ok(!(await reader.invoke("stage.lights.set", { lights: [lamp] })).ok);
  for (const bad of [
    [cone, lamp, lamp],
    [{ ...cone, innerAngle: 0.7 }],
    [{ ...cone, direction: [0, 0, 0] }],
    [{ ...lamp, radius: -1 }],
  ]) {
    assert.ok(!(await writer.invoke("stage.lights.set", { lights: bad })).ok);
  }
  assert.equal(changes.length, 0);
  assert.ok((await writer.invoke("stage.lights.set", { lights: [lamp, cone] })).ok);
  assert.deepEqual(lights.list(), [lamp, cone]);
  await writer.invoke("stage.lights.set", { lights: [] });
  assert.deepEqual(lights.list(), []);
  await writer.invoke("stage.lights.set", {});
  assert.deepEqual(lights.list(), [lamp]);
});
