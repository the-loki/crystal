import assert from "node:assert/strict";
import { test } from "node:test";
import { Memory } from "@crystal/resources";
import { createCascade } from "../index.ts";
import { recorder } from "./recorder.ts";
import { heightAt } from "./terrain.ts";

const near = [-10816, 148, 7828] as const;
const airport = [2048, 514, 8480] as const;

test("fall batches reuse uploads on a seek, skip the airport and release all handles", () => {
  const port = recorder();
  const stage = createCascade(port, heightAt);
  const uploads = port.live();
  try {
    assert.ok(uploads > 0);
    const visible = stage.update(near, 18);
    assert.ok(visible.length);
    const first = visible.map((b) => b.instances.map((i) => [i.motionId, ...i.model]));
    assert.equal(stage.update(airport, 12).length, 0);
    assert.deepEqual(
      stage.update(near, 18).map((b) => b.instances.map((i) => [i.motionId, ...i.model])),
      first,
    );
    assert.equal(port.live(), uploads);
    assert.ok(port.materials.every((id) => id >= 2300 && id < 2400));
    assert.equal(new Set(port.materials).size, port.materials.length);
    assert.throws(() => stage.update(near, NaN));
    assert.throws(() => stage.update([0, Infinity, 0], 2));
  } finally {
    stage.destroy();
    assert.equal(port.live(), 0);
  }
  assert.throws(() => stage.update(near, 18));
});

test("mismatched terrain and interrupted uploads leave no waterfall handles", () => {
  const port = recorder();
  const none = createCascade(port, () => 45);
  assert.equal(none.update(near, 1).length, 0);
  none.destroy();
  assert.equal(port.live(), 0);
  const broken = recorder(3);
  assert.throws(() => createCascade(broken, heightAt), /Upload failed/);
  assert.equal(broken.live(), 0);
});

test("stone templates cast static sun shadows and flying spray never dirties shadow pages", () => {
  const port = recorder();
  const stage = createCascade(port, heightAt);
  try {
    const rows = stage.update(near, 12);
    const fixed = rows.filter((row) => row.castShadow);
    for (const zone of ["palisade", "narrows"]) {
      const rows = fixed.filter((row) =>
        String(row.instances[0].motionId).startsWith(`cascade/${zone}/`),
      );
      assert.ok(rows.length >= 2 && rows.length <= 4, zone);
    }
    for (const row of fixed) assert.ok(row.revision === 0 && !row.transparent);
    const before = fixed.flatMap((b) => b.instances.map((i) => i.model));
    const after = stage
      .update(near, 59)
      .filter((b) => b.castShadow)
      .flatMap((b) => b.instances.map((i) => i.model));
    assert.ok(after.every((m, i) => m === before[i]));
    assert.ok(rows.filter((r) => r.transparent).every((r) => r.castShadow === false));
  } finally {
    stage.destroy();
  }
});

test("suspended droplets share one ordered draw and a bounded, reusable upload", () => {
  const port = recorder();
  const memory = new Memory();
  const stage = createCascade(port, heightAt, memory);
  try {
    const rows = stage.update(near, 18);
    const bytes = memory.status().ram.used;
    assert.ok(bytes > 0 && bytes < 70_000);
    assert.equal(port.writes.length, 1);
    assert.equal(port.writes[0].byteLength, bytes);
    assert.ok(
      rows.some(
        (r) =>
          r.transparent && r.instances.length === 1 && r.instances[0].motionId === "cascade/spray",
      ),
    );
    stage.update(airport, 8);
    assert.equal(port.writes.length, 1);
    stage.update(near, 19);
    stage.update(near, 18);
    assert.notDeepEqual(port.writes[0], port.writes[1]);
    assert.deepEqual(port.writes[0], port.writes[2]);
    assert.equal(memory.status().ram.used, bytes);
  } finally {
    stage.destroy();
  }
  assert.equal(memory.status().ram.used, 0);
});

test("lake springs stay visible independently of the distant gorge and release their geometry", () => {
  const port = recorder();
  const stage = createCascade(port, heightAt);
  try {
    const rows = stage.update([2504, 18, 2901], 7);
    assert.ok(
      rows.some((r) => !r.transparent && r.instances[0].motionId === "cascade/opal/current"),
    );
    assert.ok(rows.some((r) => !r.transparent && r.instances[0].motionId === "cascade/opal/bed"));
    assert.ok(rows.every((r) => String(r.instances[0].motionId).startsWith("cascade/opal/")));
    assert.equal(stage.update([4500, 18, 2800], 7).length, 0);
  } finally {
    stage.destroy();
  }
  assert.equal(port.live(), 0);
});

test("local reflection capture never reads style tags as emitted radiance", () => {
  const port = recorder();
  const stage = createCascade(port, heightAt);
  try {
    for (const eye of [near, [2496, 12, 2880] as const, [-6424, 80, 5240] as const]) {
      const rows = stage.update(eye, 17);
      for (const row of rows)
        for (const item of row.instances) {
          assert.equal(item.emissive ?? 0, 0, String(item.motionId));
        }
    }
  } finally {
    stage.destroy();
  }
});
