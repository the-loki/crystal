import assert from "node:assert/strict";
import { test } from "node:test";
import { World } from "@crystal/core";
import { type StaticCollider, staticBody } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { landscape } from "../terrain.ts";

const heightAt = (x: number, z: number) => 66 + 0.008 * x + 0.03 * z;
const colliders = [
  { center: [127, 125, 22] as const, size: [5.8, 4, 37] as const, yaw: Math.PI / 2 },
  { center: [14455, 740, -15551] as const, size: [12, 40, 23] as const },
];

function installed(world: World) {
  const list: StaticCollider[] = [];
  world.query(staticBody).each((_, body) => list.push(body));
  return list;
}

test("the moving floor shares tile edges, only replaces exposed rows and unloads distant boxes", () => {
  const world = new World(),
    memory = new Memory();
  const map = landscape(world, { heightAt, colliders, memory });
  map.move([125, 203, 18]);
  const first = installed(world);
  assert.equal(first.length, 10);
  assert.equal(map.floor([114, 158, 22]), 127);
  assert.ok(map.floor([127, 158, 16]) < 100);
  const corners = [];
  for (const body of first)
    if (body.shape.type === "mesh") {
      const { positions: v } = body.shape;
      for (let i = 0; i < v.length; i += 3) {
        const [x, , z] = body.position;
        if (x + v[i] === 128 && z + v[i + 2] === 0) corners.push(v[i + 1]);
      }
    }
  assert.equal(corners.length, 4);
  assert.ok(corners.every((value) => Math.abs(value - heightAt(128, 0)) < 1e-5));
  map.move([137, 206, 19]);
  assert.equal(installed(world).filter((t) => first.includes(t)).length, 7);
  map.move([14455, 975, -15551]);
  const moved = installed(world);
  assert.equal(moved.filter((t) => first.includes(t)).length, 0);
  assert.equal(moved.length, 10);
  assert.ok(memory.status().ram.used > 0);
  map.dispose();
  assert.equal(0, memory.status().count);
  assert.equal(0, world.inspect().total);
});

test("the warp guard rejects buried aircraft, rotated obstacles and out-of-range positions", () => {
  const map = landscape(new World(), { heightAt, colliders });
  const ok = (x: number, y: number, z: number, heading = 0) =>
    map.accepts({ position: [x, y, z], heading });
  assert.ok(ok(113, 131, 22));
  assert.ok(!ok(113, 125, 22));
  assert.ok(!ok(113, 30, 22));
  assert.ok(!ok(17000, 900, 22));
  assert.ok(!ok(100, 5801, 22));
  assert.ok(!ok(100, 200, 22, NaN));
  assert.ok(!ok(100, NaN, 22));
  assert.ok(ok(130, 85, 22));
  map.dispose();
});

test("level tiles avoid unnecessary subdivisions while saddle cells retain their measured midpoint", () => {
  const world = new World();
  const heightAt = (x: number, z: number) =>
    x === 0 || z === 0 ? 32 : 32 + Math.min(8, Math.max(x, 0)) * Math.min(8, Math.max(z, 0)) * 0.5;
  const land = landscape(world, { heightAt, colliders: [] });
  land.move([4, 70, 4]);
  const tiles = installed(world);
  const flat = tiles.find((t) => t.position[0] < 0 && t.position[2] < 0);
  const saddle = tiles.find((t) => t.position[0] === 0 && t.position[2] === 0);
  assert.ok(flat?.shape.type === "mesh" && saddle?.shape.type === "mesh");
  assert.equal(flat.shape.indices.length, 16 * 16 * 6);
  let center = false;
  const v = saddle.shape.positions;
  for (let i = 0; i < v.length; i += 3)
    if (v[i] === 4 && v[i + 1] === 40 && v[i + 2] === 4) center = true;
  assert.ok(center);
  land.dispose();
});

test("the warp guard accounts for the wing span at the face of an escarpment", () => {
  const terrain = landscape(new World(), { heightAt: (x) => (x > 4 ? 58 : 18), colliders: [] });
  assert.ok(!terrain.accepts({ position: [0, 21, 0], heading: 0 }));
  terrain.dispose();
});

test("centimetre drift at a tile boundary does not repeatedly recook terrain", () => {
  const world = new World();
  const map = landscape(world, { heightAt, colliders: [] });
  map.move([128.008, 100, 128.01]);
  const first = installed(world);
  for (let i = 0; i < 100; i++) map.move([128 + Math.sin(i), 100, 128 + Math.cos(i)]);
  assert.ok(installed(world).every((body) => first.includes(body)));
  map.dispose();
});
