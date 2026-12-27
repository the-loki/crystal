import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory } from "@crystal/resources";
import { recorder } from "../../cascade/test/recorder.ts";
import { heightAt } from "../../cascade/test/terrain.ts";
import { createOasis } from "../index.ts";
import { createWetland } from "../placement.ts";

test("the six basins reuse a depth-writing material and committed meshes across seasons", () => {
  const port = recorder(),
    memory = new Memory();
  const wetland = createWetland(heightAt, memory);
  const stage = createOasis(port, wetland, memory);
  const near = [5250, 93, 10812] as const;
  try {
    const rows = stage.update(near, 14);
    const water = rows.filter((r) => String(r.instances[0]?.motionId).endsWith("/water"));
    assert.equal(water.length, 6);
    assert.equal(rows.filter((r) => String(r.instances[0]?.motionId).endsWith("/shore")).length, 6);
    assert.ok(water.every((r) => !r.transparent && !r.castShadow && r.pbr === water[0].pbr));
    assert.ok(port.materials.every((id) => id >= 2500 && id < 2600));
    const count = port.live();
    assert.equal(stage.update([-8000, 91, 2400], 12).length, 0);
    const back = stage.update(near, 14, [5260, 75, 10820], 0.9, 1);
    assert.ok(back.some((r) => r.mesh === water[0].mesh));
    assert.equal(port.live(), count);
    assert.throws(() => stage.update(near, NaN));
  } finally {
    stage.destroy();
    wetland.destroy();
  }
  assert.equal(port.live(), 0);
  assert.equal(memory.status().count, 0);
  assert.throws(() => stage.update(near, 7));
});

test("an interrupted mesh upload returns all resources and leaves the reusable wetland intact", () => {
  const memory = new Memory(),
    port = recorder(4);
  const wetland = createWetland(heightAt, memory);
  const bytes = memory.status().ram.used;
  try {
    assert.throws(() => createOasis(port, wetland, memory), /Upload failed/);
    assert.equal(memory.status().ram.used, bytes);
    assert.equal(port.live(), 0);
    assert.equal(wetland.levelAt(5272, 10872), 68);
  } finally {
    wetland.destroy();
  }
});
