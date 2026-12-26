import assert from "node:assert/strict";
import test from "node:test";
import { World } from "@crystal/core";
import { multiply, transform } from "@crystal/geometry";
import { Memory } from "@crystal/resources";
import { local, Spatial, spawn } from "../src/index.ts";

test("matrix composition preserves shears, root pivots and in-place local edits", () => {
  const world = new World(),
    scene = new Spatial(world);
  const child = spawn(world);
  const pos: [number, number, number] = [1, 2, 3];
  const rotation = [0, 0, Math.PI / 2] as const,
    scale = [2, 3, 1] as const;
  const root = spawn(world, { position: pos, rotation, scale });
  const leafRotation = [0, Math.sin(0.5), 0, Math.cos(0.5)] as const;
  world.set(child, local, { parent: root, position: [1, 0, 0], rotation: leafRotation });
  const other = spawn(world);
  scene.sync();
  const matrix = scene.matrix(child);
  assert.deepEqual(
    matrix,
    multiply(transform(pos, rotation, scale), transform([1, 0, 0], leafRotation)),
  );
  assert.equal(scene.stats().transformed, 3);
  pos[0] += 1;
  const unchanged = scene.matrix(other);
  scene.sync();
  assert.equal(scene.stats().transformed, 2);
  assert.equal(scene.matrix(child)?.[12], 2);
  assert.equal(scene.matrix(other), unchanged);
  world.set(root, local, { position: [...pos], rotation, scale });
  scene.sync();
  assert.equal(scene.stats().transformed, 0);
});

test("orphans stay hidden until reparented, visibility alone does not rebuild matrices", () => {
  const world = new World(),
    scene = new Spatial(world);
  const root = spawn(world),
    child = spawn(world, { parent: root }),
    leaf = spawn(world, { parent: child });
  scene.sync();
  assert.equal(scene.visible(leaf), true);
  world.set(root, local, { visible: false });
  scene.sync();
  assert.equal(scene.visible(leaf), false);
  assert.equal(scene.stats().transformed, 0);
  world.destroy(root);
  scene.sync();
  assert.equal(scene.matrix(leaf), undefined);
  assert.equal(scene.matrix(root), undefined);
  assert.equal(scene.visible(leaf), false);
  world.set(child, local, { position: [7, 2, 3] });
  scene.sync();
  assert.equal(scene.visible(leaf), true);
  assert.equal(scene.matrix(leaf)?.[12], 7);
});

test("deep chains are iterative, cycles fail fast and a corrected world can sync again", () => {
  const world = new World(),
    scene = new Spatial(world);
  const first = spawn(world);
  let root = first;
  for (let i = 0; i < 10000; i++) {
    const next = spawn(world);
    world.set(root, local, { parent: next, position: [1, 0, 0] });
    root = next;
  }
  scene.sync();
  assert.equal(scene.matrix(first)?.[12], 10000);
  world.set(root, local, { parent: first });
  assert.throws(() => scene.sync(), /cycle/i);
  world.set(root, local, {});
  scene.sync();
  assert.equal(scene.matrix(first)?.[12], 10000);
});

test("reserved matrices follow the world and disposal leaves component ownership intact", () => {
  const world = new World(),
    memory = new Memory({ ram: 128 }),
    scene = new Spatial(world, { memory });
  const first = spawn(world),
    second = spawn(world);
  scene.sync();
  assert.equal(memory.status().ram.used, 128);
  const extra = spawn(world);
  assert.throws(() => scene.sync(), { name: "BudgetError" });
  assert.equal(memory.status().ram.used, 0);
  world.destroy(second);
  world.destroy(extra);
  scene.sync();
  assert.equal(memory.status().ram.used, 64);
  scene.dispose();
  scene.dispose();
  assert.equal(memory.status().ram.used, 0);
  assert.equal(scene.matrix(first), undefined);
  assert.equal(world.has(first, local), true);
  assert.throws(() => scene.sync(), /disposed/);
});
