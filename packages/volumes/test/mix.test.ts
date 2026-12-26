import assert from "node:assert/strict";
import { test } from "node:test";
import { World } from "@crystal/core";
import type { PostOptions } from "@crystal/post";
import { Volumes, volume } from "../src/index.ts";

const global = { type: "global" } as const;
const sphere = { type: "sphere", center: [0, 0, 0], radius: 1 } as const;

test("ascending priorities blend only overridden properties and preserve post switches", () => {
  const world = new World(),
    zones = new Volumes(world);
  const cave = world.create(),
    sky = world.create();
  world.set(cave, volume, {
    shape: sphere,
    priority: 2,
    blendRadius: 4,
    post: { bloom: 1 },
    params: { density: 0.4 },
  });
  world.set(sky, volume, {
    shape: global,
    priority: -1,
    weight: 0.5,
    post: { bloom: 0.4, exposure: 2 },
    params: { density: 0.1 },
  });
  zones.sync();
  const base: PostOptions = { antialias: true, upscale: true };
  const blend = zones.sample([3, 0, 0], {
    post: base,
    params: { density: 0.3, height: 4 },
    hdr: true,
  });
  assert.ok(Math.abs(blend.post.bloom - 0.6) < 1e-12);
  assert.equal(blend.post.exposure, 1.5);
  assert.equal(blend.post.threshold, 1);
  assert.equal(blend.post.antialias, true);
  assert.equal(blend.post.upscale, true);
  assert.equal(blend.params.height, 4);
  assert.ok(Math.abs(blend.params.density - 0.3) < 1e-12);
  assert.equal(zones.sample([0, 0, 0]).post.bloom, 1);
  assert.equal(zones.sample([30, 0, 0]).post.bloom, 0.2);
  assert.equal(zones.sample([30, 0, 0]).post.threshold, 0.72);
  assert.deepEqual(base, { antialias: true, upscale: true });
  assert.deepEqual(
    zones.entries().map((r) => r.id),
    [sky, cave],
  );
});

test("equal priorities break ties by entity id after table compaction and read fresh numeric edits on sync", () => {
  const world = new World(),
    zones = new Volumes(world);
  const first = world.create(),
    left = world.create(),
    right = world.create();
  const params = { amount: 4 },
    post = { bloom: 1.5 };
  world.set(first, volume, { shape: global });
  world.set(left, volume, { shape: global, post: { bloom: 0.1 } });
  world.set(right, volume, { shape: global, post, params });
  world.destroy(first);
  zones.sync();
  assert.equal(zones.sample([0, 0, 0]).post.bloom, 1.5);
  post.bloom = 0.75;
  params.amount = 5;
  assert.equal(zones.sample([0, 0, 0]).params.amount, 4);
  zones.sync();
  assert.equal(zones.sample([0, 0, 0]).post.bloom, 0.75);
  assert.equal(zones.sample([0, 0, 0]).params.amount, 5);
  world.set(right, volume, { shape: global, enabled: false, post });
  zones.sync();
  assert.equal(zones.sample([0, 0, 0]).post.bloom, 0.1);
});

test("invalid overrides cannot publish bad frame controls or corrupt numeric channels", () => {
  const world = new World(),
    zones = new Volumes(world);
  const id = world.create();
  for (const post of [
    { bloom: -1 },
    { saturation: NaN },
    { temperature: 1.1 },
    { vignette: 2 },
    { sharpness: 2 },
  ]) {
    world.set(id, volume, { shape: global, post });
    assert.throws(() => zones.sync(), RangeError);
  }
  world.set(id, volume, { shape: global, params: { density: NaN } });
  assert.throws(() => zones.sync(), RangeError);
  world.set(id, volume, { shape: global, post: { threshold: 2 } });
  zones.sync();
  assert.equal(zones.sample([0, 0, 0], { hdr: true }).post.threshold, 2);
  assert.throws(() => zones.sample([0, 0, 0]), RangeError);
});
