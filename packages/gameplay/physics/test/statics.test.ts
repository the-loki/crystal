import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { createPhysics, physicsSystem, staticBody } from "@crystal/physics";
import { BudgetError, Memory } from "@crystal/resources";

const ground = {
  id: 1,
  shape: { type: "box", halfExtents: [8, 0.5, 8] },
  position: [0, -0.5, 0],
} as const;
const ball = {
  id: 2,
  motion: "dynamic",
  shape: { type: "sphere", radius: 0.5 },
  position: [0, 2, 0],
} as const;

test("Adding a floor changes collision and ray queries, removing it wakes sleeping neighbors", async (t) => {
  const scene = await createPhysics({ bodies: [ball] });
  t.after(() => scene.dispose());
  scene.updateStatics({ add: [ground] });
  assert.equal(scene.inspect().tick, 0);
  assert.equal(scene.inspect().streamedBodies, 1);
  assert.equal(scene.inspect().bodyCount, 2);
  assert.equal(scene.raycast([2, 2, 0], [0, -4, 0])?.id, ground.id);
  const settled = scene.step(180);
  assert.ok(Math.abs(settled.transforms[1] - 0.5) < 0.03);
  assert.deepEqual([...settled.ids], [ball.id]);
  assert.equal(scene.inspect().activeBodies, 0);
  scene.updateStatics({ remove: [ground.id] });
  assert.equal(scene.inspect().streamedBodies, 0);
  assert.equal(scene.inspect().activeBodies, 1);
  assert.equal(scene.raycast([2, 2, 0], [0, -4, 0]), null);
  assert.ok(scene.step(60).transforms[1] < -2);
});

test("A rejected static batch preserves all prior bodies and reservations", async (t) => {
  const memory = new Memory();
  const scene = await createPhysics({ bodies: [ball], memory });
  t.after(() => scene.dispose());
  scene.updateStatics({ add: [ground] });
  const pinned = memory.status().ram.pinned;
  const add = { ...ground, id: 3 };
  assert.throws(() => scene.updateStatics({ add: [add, add], remove: [1] }), /duplicate/i);
  assert.throws(() => scene.updateStatics({ add: [{ ...ground, id: 2 }] }), /duplicate/i);
  assert.throws(() => scene.updateStatics({ remove: [1, 1] }), /duplicate/i);
  assert.throws(() => scene.updateStatics({ remove: [1, 2] }), /unknown/i);
  assert.throws(() => scene.updateStatics({ add: [ground] }), /duplicate/i);
  assert.throws(() => scene.updateStatics({ add: [ball], remove: [1] }), /static/i);
  assert.throws(
    () => scene.updateStatics({ remove: [1], add: [add, { ...add, id: 4, friction: -1 }] }),
    /friction/,
  );
  assert.equal(memory.status().ram.pinned, pinned);
  assert.equal(scene.inspect().bodyCount, 2);
  assert.equal(scene.raycast([2, 2, 0], [0, -4, 0])?.id, 1);
  scene.updateStatics({ remove: [1], add: [{ ...ground, position: [0, -2, 0] }] });
  assert.ok(Math.abs((scene.raycast([2, 2, 0], [0, -4, 0])?.position[1] ?? 0) + 1.5) < 0.001);
  assert.equal(memory.status().ram.pinned, pinned);
  assert.throws(
    () => scene.step(1, [{ type: "teleport", id: 1, position: [0, 3, 0] }]),
    /unknown/i,
  );
});

test("Static records release their budget independently and repeated body removal reuses the heap", async () => {
  const memory = new Memory();
  const scene = await createPhysics({ bodies: [], memory });
  const base = memory.status().ram.pinned;
  const pin = memory.reserve("Other application data", { ram: memory.status().ram.limit - base });
  assert.throws(() => scene.updateStatics({ add: [ground] }), BudgetError);
  assert.equal(scene.inspect().bodyCount, 0);
  pin.release();
  const cycle = () => {
    for (let i = 0; i < 100; i++) {
      scene.updateStatics({ add: [ground] });
      const info = scene.inspect();
      assert.equal(memory.status().ram.pinned, info.memoryBytes + info.estimatedJsBytes);
      assert.ok(memory.status().ram.pinned > base);
      scene.updateStatics({ remove: [1] });
      assert.equal(memory.status().ram.pinned, base);
    }
    return scene.inspect().freeBytes;
  };
  assert.equal(cycle(), cycle());
  scene.updateStatics({ add: [ground, { ...ground, id: 2 }] });
  scene.dispose();
  assert.equal(memory.status().count, 0);
  assert.throws(() => scene.updateStatics({ add: [ground] }), /disposed/);
});

test("The physics phase applies ECS static component changes before solving the same tick", async () => {
  const game = new Game();
  const scene = await createPhysics({ bodies: [] });
  const floor = game.world.create();
  const observed: number[] = [];
  game
    .use({
      name: "cell",
      systems: [
        {
          phase: "update",
          run: ({ tick, world }) => {
            if (tick === 1)
              world.set(floor, staticBody, { shape: ground.shape, position: ground.position });
            if (tick === 3)
              world.set(floor, staticBody, {
                shape: { type: "capsule", halfHeight: 1, radius: 0.5 },
                position: [0, 3, 0],
              });
            if (tick === 4) world.destroy(floor);
          },
        },
        {
          phase: "late",
          run: () => {
            observed.push(scene.raycast([0, 6, 0], [0, -9, 0])?.position[1] ?? -1);
          },
        },
      ],
    })
    .use(physicsSystem(scene));
  await game.step(5);
  assert.deepEqual(
    observed.map((x) => Math.round(x * 10)),
    [0, 0, 45, -10, -10],
  );
  assert.equal(scene.inspect().bodyCount, 0);
  assert.equal(scene.inspect().tick, 5);
  await game.dispose();
});

test("An impossible multi-body reservation leaves cached resources and all static bodies intact", async () => {
  const memory = new Memory();
  const scene = await createPhysics({ memory, bodies: [] });
  const pin = memory.reserve("Other data", {
    ram: memory.status().ram.limit - memory.status().ram.pinned - 512,
  });
  memory
    .asset({ label: "Reusable asset", ram: 512, create: () => 0 })
    .acquire()
    .release();
  try {
    assert.throws(() => scene.updateStatics({ add: [ground, { ...ground, id: 2 }] }), BudgetError);
    assert.equal(scene.inspect().streamedBodies, 0);
    assert.equal(memory.status().ram.idle, 512);
    assert.equal(memory.status().evicted.pressure, 0);
  } finally {
    scene.dispose();
    pin.release();
    memory.close();
  }
  assert.equal(memory.status().count, 0);
});

test("The supported body limit is checked before loading WASM and before staging replacements", async (t) => {
  const bodies = Array.from({ length: 10241 }, (_, id) => ({ ...ball, id }));
  await assert.rejects(createPhysics({ bodies, moduleUrl: "./missing.js" }), /capacity/);
  const scene = await createPhysics({ bodies: [ball] });
  t.after(() => scene.dispose());
  const add = Array.from({ length: 10240 }, (_, i) => ({ ...ground, id: i + 3 }));
  assert.throws(() => scene.updateStatics({ add }), /capacity/);
  assert.equal(scene.inspect().bodyCount, 1);
});
