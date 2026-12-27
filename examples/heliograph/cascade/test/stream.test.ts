import assert from "node:assert/strict";
import { test } from "node:test";
import { transformPoint } from "@crystal/geometry";
import { sitePose } from "../falls.ts";
import { cascadeColliders } from "../index.ts";
import { solid } from "../ledge.ts";
import { channels } from "../placement.ts";
import { openChannels, stream } from "../stream.ts";
import { heightAt } from "./terrain.ts";

test("the spring outlets only open when the confluence and source elevations match", () => {
  assert.deepEqual(
    openChannels(() => 2),
    [],
  );
  assert.deepEqual(
    openChannels(() => -4),
    [],
  );
  assert.deepEqual(openChannels(heightAt), channels);
});

test("every half-meter of flow is downhill with a wet center and increasing travel time", () => {
  for (const channel of channels) {
    const { sections } = stream(channel, heightAt);
    const m = sitePose(channel);
    let age = -1,
      head = -1,
      previous = -20,
      rapids = 0,
      slow = 0;
    assert.ok(sections.length > 200 && sections.length < 600);
    for (const { x, y, z, elapsed, speed, left, right } of sections) {
      const [a, , b] = transformPoint(m, [x, y, z]);
      const bed = heightAt(a, b);
      assert.ok(
        y > bed + 0.073 && y > head && elapsed > age && z > previous,
        `Dry stream at ${channel.id} ${z} ${y - bed}`,
      );
      assert.ok(left > 0.12 && right > 0.12 && left < 16 && right < 16);
      assert.ok(speed > 0.5 && speed < 9);
      if (speed > 3.8) rapids++;
      if (speed < 2) slow++;
      age = elapsed;
      head = y;
      previous = z;
    }
    assert.ok(rapids > 10 && slow > 7, `Flow range ${rapids} ${slow}`);
  }
});

test("both stream banks turn down into the existing slope and the current stays within the bed", () => {
  for (const channel of channels) {
    const { water, bed } = stream(channel, heightAt);
    const m = sitePose(channel);
    for (const { vertices: v, indices } of [water, bed]) {
      assert.ok(indices.length < 99000 && indices.every((i) => i < v.length / 12));
      assert.ok(v.every(Number.isFinite));
    }
    let ends = 0,
      tops = 0;
    for (let i = 0; i < bed.vertices.length; i += 12) {
      const v = bed.vertices;
      if (v[i + 6] !== 0 && v[i + 6] !== 1) continue;
      const [x, y, z] = transformPoint(m, [v[i], v[i + 1], v[i + 2]]);
      assert.ok(y < heightAt(x, z) - 0.081, `Hanging bank at ${x}, ${z}`);
      ends++;
    }
    for (let i = 0; i < water.vertices.length; i += 12) {
      const v = water.vertices;
      assert.ok(v[i + 4] > 0.11, `Folded current ${v[i + 4]}`);
      if (v[i + 7] > 0.9) tops++;
    }
    assert.ok(ends > 300 && tops > 600);
  }
});

test("riparian boulders and humid banks cover the steep tributary without obstructing the channel", () => {
  const canyon = channels.find((c) => !c.salt);
  assert.ok(canyon);
  const { stones, plants } = stream(canyon, heightAt);
  assert.ok(stones.length > 172 && stones.length < 712);
  assert.ok(plants.length > 258 && plants.length < 1380);
  assert.ok(new Set(plants.map((p) => p.kind)).size >= 3);
  for (const {
    center: [x, y, z],
    size: [w, h, d],
  } of stones) {
    assert.ok(y - h * 0.5 <= heightAt(x, z) + 0.026);
    assert.ok(w < 9 && d < 9 && h < 14);
  }
  const sites = plants.map(({ position: [, y] }) => y);
  assert.ok(Math.min(...sites) < 1.8 && Math.max(...sites) > 14);
  assert.ok(stones.every((s) => s.wet > 0.38));
});

test("steep banks damp the open-sky glare and keep all large flanking rocks in the flight hulls", () => {
  const canyon = channels.find((c) => !c.salt);
  const pool = channels.find((c) => c.salt);
  assert.ok(canyon && pool);
  const { water, stones } = stream(canyon, heightAt);
  const index = cascadeColliders(heightAt);
  const large = stones.filter(solid);
  assert.ok(large.length >= 11 && large.length < 75);
  for (const s of large)
    assert.ok(
      index.some((b) => b.center[0] === s.center[0] && b.center[2] === s.center[2]),
      "Missing flight obstacle",
    );
  const exposed = stream(pool, heightAt).water.vertices;
  const occlusion = (v: Float32Array) => v.filter((_, i) => i % 12 === 11);
  const mean = (a: Float32Array) => a.reduce((x, y) => x + y, 0) / a.length;
  const sheltered = occlusion(water.vertices);
  assert.ok(sheltered.every((x) => x > 0.11 && x <= 1));
  assert.ok(mean(sheltered) < 0.61 && mean(occlusion(exposed)) > 0.89);
});

test("the opal run alternates quiet shelves with short falls and irregular pool widths", () => {
  const pool = channels.find((c) => c.salt);
  assert.ok(pool);
  const { sections } = stream(pool, heightAt);
  let still = 0,
    fall = 0,
    narrow = 0,
    wide = 0;
  for (const row of sections) {
    if (row.speed < 1.82) still++;
    if (row.speed > 5.41) fall++;
    const width = row.left + row.right;
    if (width < 9) narrow++;
    if (width > 21) wide++;
  }
  assert.ok(
    still > 78 && fall > 13 && narrow > 9 && wide > 32,
    JSON.stringify({ still, fall, narrow, wide }),
  );
});

test("calcite fans conceal the regular edge of the salt run without sawtooth banks", () => {
  const site = channels.find((c) => c.salt);
  assert.ok(site);
  const { sections, bed } = stream(site, heightAt);
  let widest = 0,
    variation = 0;
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    variation = Math.max(variation, Math.abs(a.left - b.left), Math.abs(a.right - b.right));
  }
  const v = bed.vertices;
  for (let i = 0; i < v.length; i += 12) widest = Math.max(widest, Math.abs(v[i]));
  assert.ok(widest > 27 && variation < 1.69, JSON.stringify({ widest, variation }));
});
