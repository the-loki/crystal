import assert from "node:assert/strict";
import test from "node:test";
import { World } from "@crystal/core";
import { transform } from "@crystal/geometry";
import type { Batch } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { drawable, local, Spatial, spawn } from "../src/index.ts";

function mesh() {
  return {
    destroy() {
      assert.fail("The renderer owns meshes");
    },
  };
}

test("per-instance material values merge, binding and caster differences stay isolated", () => {
  const world = new World(),
    scene = new Spatial(world),
    shared = mesh();
  const color: [number, number, number] = [1, 0, 0];
  const texture = {} as GPUTextureView;
  const first = spawn(world, {}, { mesh: shared, tint: color });
  spawn(world, {}, { mesh: shared, roughness: 0.3, metallic: 0.4, emissive: 0.2 });
  spawn(world, {}, { mesh: shared, surface: "metal" });
  spawn(world, {}, { mesh: shared, albedoMap: texture });
  spawn(world, {}, { mesh: shared, albedoMap: texture });
  spawn(world, {}, { mesh: shared, castShadow: false });
  spawn(world, {}, { mesh: mesh() });
  const batches = scene.sync();
  assert.deepEqual(
    batches.map((b) => b.instances.length),
    [2, 1, 2, 1, 1],
  );
  assert.equal(batches[0].instances[1].metallic, 0.4);
  assert.equal(batches[2].albedoMap, texture);
  const versions = batches.map((b) => b.revision);
  const before = batches[0].instances[0];
  color[0] = 0.7;
  const frame = scene.sync();
  assert.equal(frame[0].instances[0].tint?.[0], 0.7);
  assert.equal(frame[0].instances[0].motionId, before.motionId);
  assert.notEqual(frame[0].revision, versions[0]);
  assert.deepEqual(
    frame.slice(1).map((b) => b.revision),
    versions.slice(1),
  );
  world.remove(first, drawable);
  assert.equal(scene.sync()[0].instances.length, 1);
  scene.dispose();
});

test("an imported batch composes each root, follows animation revisions and releases instances", () => {
  const world = new World(),
    memory = new Memory(),
    scene = new Spatial(world, { memory });
  const source: Batch = {
    mesh: mesh(),
    instances: [{ model: transform([2, 0, 0]), motionId: "leaf" }],
    revision: 0,
  };
  const a = spawn(world, { position: [1, 0, 0] }, { batches: [source] });
  const b = spawn(world, { position: [5, 0, 0] }, { batches: [source] });
  const batch = scene.sync()[0];
  assert.deepEqual(
    batch.instances.map((i) => i.model[12]),
    [3, 7],
  );
  assert.equal(memory.status().ram.used, 256);
  const version = batch.revision,
    second = batch.instances[1].motionId;
  assert.notEqual(second, batch.instances[0].motionId);
  assert.equal(scene.sync()[0].revision, version);
  assert.equal(scene.stats().composed, 0);
  source.instances[0].model[12] = 4;
  source.revision = 1;
  assert.equal(scene.sync()[0], batch);
  assert.equal(batch.instances[1].model[12], 9);
  assert.notEqual(batch.revision, version);
  delete source.revision;
  source.instances[0].model[12] = 7;
  scene.sync();
  assert.equal(batch.instances[1].model[12], 12);
  source.instances[0].model[12] = 10;
  scene.sync();
  assert.equal(batch.instances[1].model[12], 15);
  world.destroy(a);
  assert.equal(scene.sync()[0].instances[0].motionId, second);
  world.set(b, local, { visible: false });
  assert.equal(scene.sync().length, 0);
  assert.equal(memory.status().ram.used, 64);
  world.destroy(b);
  scene.sync();
  assert.equal(memory.status().ram.used, 0);
});

test("static frames reuse batches, instances and matrices for thousands of entities", () => {
  const world = new World(),
    scene = new Spatial(world),
    shared = mesh();
  const root = spawn(world);
  for (let i = 0; i < 4096; i++)
    spawn(world, { parent: root, position: [i, 0, 0] }, { mesh: shared });
  const batches = scene.sync(),
    batch = batches[0],
    version = batch.revision;
  const instances = batch.instances.slice(),
    models = instances.map((i) => i.model);
  for (let frame = 0; frame < 20; frame++) {
    assert.equal(scene.sync(), batches);
    assert.equal(scene.stats().transformed, 0);
    assert.equal(batches[0], batch);
    assert.equal(batch.revision, version);
  }
  for (const [i, instance] of batch.instances.entries()) {
    assert.equal(instance, instances[i]);
    assert.equal(instance.model, models[i]);
  }
  world.set(root + 40, local, { parent: root, position: [2, 0, 0] });
  scene.sync();
  assert.equal(scene.stats().transformed, 1);
  assert.notEqual(batch.revision, version);
  assert.equal(batch.instances[39].model[12], 2);
});

test("changing from imported to direct meshes reuses the same matrix budget", () => {
  const world = new World(),
    memory = new Memory({ ram: 128 }),
    scene = new Spatial(world, { memory });
  const source: Batch = { mesh: mesh(), instances: [{ model: transform() }] };
  const id = spawn(world, {}, { batches: [source] });
  scene.sync();
  world.set(id, drawable, { mesh: source.mesh });
  spawn(world, {}, { mesh: source.mesh });
  assert.equal(scene.sync()[0].instances.length, 2);
  assert.equal(memory.status().ram.used, 128);
  world.set(id, drawable, { batches: [source] });
  assert.throws(() => scene.sync(), { name: "BudgetError" });
  assert.equal(memory.status().ram.used, 0);
  world.remove(id, drawable);
  assert.equal(scene.sync()[0].instances.length, 1);
});

test("same-frame reparenting, component swaps and recovery preserve visibility and revision", () => {
  const world = new World(),
    scene = new Spatial(world),
    shared = mesh();
  const first = spawn(world, { position: [1, 0, 0] });
  const parent = spawn(world, { position: [2, 0, 0] });
  const child = spawn(world, { parent: first }, { mesh: shared });
  const original = scene.sync()[0];
  const version = original.revision;
  world.destroy(first);
  world.set(child, local, { parent });
  const edited = scene.sync()[0];
  assert.equal(edited, original);
  assert.notEqual(edited.revision, version);
  assert.equal(edited.instances[0].model[12], 2);
  world.set(parent, local, { parent: child });
  assert.throws(() => scene.sync(), /cycle/i);
  assert.equal(scene.stats().instances, 0);
  world.set(parent, local, {});
  assert.equal(scene.sync()[0].instances[0].model[12], 0);
});

test("surface maps preserve material identity when batching imported and procedural instances", () => {
  const world = new World(),
    scene = new Spatial(world),
    shared = mesh();
  const a = {} as NonNullable<Batch["pbr"]>,
    b = {} as NonNullable<Batch["pbr"]>;
  spawn(world, {}, { mesh: shared, pbr: a });
  spawn(world, {}, { mesh: shared, pbr: b });
  spawn(world, {}, { batches: [{ mesh: shared, pbr: a, instances: [{ model: transform() }] }] });
  const [first, second] = scene.sync();
  assert.equal(first.pbr, a);
  assert.equal(first.instances.length, 2);
  assert.equal(second.pbr, b);
  scene.dispose();
});
