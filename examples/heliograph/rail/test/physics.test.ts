import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { collision, createPhysics, physicsSystem, pose } from "@crystal/physics";
import { Memory } from "@crystal/resources";
import { type Collider, createFlight } from "../../flight/index.ts";
import { itinerary } from "../../survey/route.ts";
import { railColliders } from "../collision.ts";
import { railFrame, railLength, railPoint } from "../line.ts";
import { railTraffic, trainAt } from "../traffic.ts";
import { heightAt } from "./relief.ts";

function inside(box: Collider, x: number, y: number, z: number, margin = 0) {
  const c = Math.cos(box.yaw ?? 0),
    s = Math.sin(box.yaw ?? 0);
  const [u, v, w] = box.center;
  return (
    Math.abs(y - v) <= box.size[1] / 2 + margin &&
    Math.abs(c * (x - u) - s * (z - w)) <= box.size[0] / 2 + margin &&
    Math.abs(s * (x - u) + c * (z - w)) <= box.size[2] / 2 + margin
  );
}

test("The elevated deck is continuous in physics, with space under the viaduct and along the expedition path", () => {
  const boxes = railColliders(heightAt);
  assert.ok(boxes.length > 120 && boxes.length < 440);
  for (const b of boxes) {
    assert.ok(b.center.every(Number.isFinite) && b.size.every((v) => Number.isFinite(v) && v > 0));
    assert.ok(Number.isFinite(b.yaw ?? 0));
  }
  for (let d = 0; d < railLength; d += 2) {
    const [x, y, z] = railPoint(d);
    for (const h of [0, -6.2]) {
      assert.ok(
        boxes.some((b) => inside(b, x, y + h, z)),
        `Open deck at ${d}`,
      );
    }
    assert.ok(!boxes.some((b) => inside(b, x, y + 7, z, 3.99)), `Train clearance at ${d}`);
  }
  const [x, y, z] = railPoint(2048);
  assert.ok(!boxes.some((b) => inside(b, x, y - 58, z, 9)));
  const path = [itinerary[4].target, ...itinerary[5].path, itinerary[5].target];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    for (let j = 0; j <= 100; j++) {
      const at = (k: number) => a[k] + ((b[k] - a[k]) * j) / 100;
      assert.ok(boxes.every((row) => !inside(row, at(0), at(1), at(2), 58)));
    }
  }
  assert.throws(() => railColliders(() => NaN), RangeError);
});

test("The running westbound locomotive strikes a hovering craft while a higher pass clears the consist", async () => {
  const [x, y, z] = trainAt(1.5, 24).position;
  for (const h of [13, 4.1]) {
    const game = new Game();
    const memory = new Memory();
    const { world } = game;
    const { id, physics, plugin, moving, canWarp } = createFlight(world, {
      heightAt,
      colliders: railColliders(heightAt),
      memory,
      moving: railTraffic,
      spawn: [x, y + h, z],
    });
    const hits = new Set<number>();
    const solver = await createPhysics({ ...physics, memory });
    game
      .use(physicsSystem(solver))
      .use(plugin)
      .use({
        name: "rail-contact",
        systems: [
          {
            phase: "late",
            run({ events }) {
              for (const { value } of events.read(collision)) {
                if (value.type !== "begin") continue;
                if (value.a === id) hits.add(value.b);
                if (value.b === id) hits.add(value.a);
              }
            },
          },
        ],
      });
    try {
      assert.equal(moving().length, 29);
      await game.step(90);
      const cab = moving().filter((v) => v.route === "rail-cab-25");
      assert.ok(cab.length === 3);
      assert.equal(canWarp({ position: [x, y + 5, z], heading: 0 }), false);
      assert.equal(canWarp({ position: [x, y + 19, z], heading: 0 }), true);
      await game.step(90);
      assert.equal(
        cab.some((box) => hits.has(box.id)),
        h < 10,
      );
      if (h > 10) assert.equal(hits.size, 0);
    } finally {
      await game.dispose();
      assert.equal(world.query(pose).size, 0);
      assert.equal(memory.status().count, 0);
    }
  }
});

test("The arch has collision on the corner trusses and shoes with an open underpass", () => {
  const boxes = railColliders(heightAt);
  for (const d of [1888, 1904, 2192, 2208]) {
    const {
      position: [x, y, z],
      rotation: [, yaw],
    } = railFrame(d);
    const shoe = d === 1888 || d === 2208;
    const radius = shoe ? 10.25 : 5.87;
    for (const side of [-radius, radius]) {
      assert.ok(
        boxes.some((b) =>
          inside(b, x + Math.cos(yaw) * side, y - (shoe ? 78 : 40), z - Math.sin(yaw) * side),
        ),
        String(d),
      );
    }
  }
  const [x, y, z] = railPoint(2048);
  assert.ok(!boxes.some((b) => inside(b, x, y - 48, z, 12)));
});
