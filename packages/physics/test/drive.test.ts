import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Game } from "@crystal/core";
import { controlOperations } from "../src/agent.ts";
import { controlSystem, driver } from "../src/controls.ts";
import {
  createPhysics,
  type DriveCommand,
  physicsSystem,
  pose,
  vehicleState,
} from "../src/index.ts";

async function race() {
  const game = new Game<DriveCommand>(),
    id = game.world.create();
  const body = {
    id,
    motion: "dynamic",
    position: [0, 1, 0],
    mass: 1200,
    continuous: true,
    shape: { type: "box", halfExtents: [0.86, 0.25, 1.95] },
  } as const;
  const road = {
    id: 2,
    motion: "static",
    position: [0, -0.5, 0],
    friction: 1.2,
    shape: { type: "box", halfExtents: [300, 0.5, 300] },
  } as const;
  const world = await createPhysics({ bodies: [body, road], vehicles: [{ id }] });
  game.world.set(id, pose, { position: body.position, rotation: [0, 0, 0, 1] });
  game.world.set(id, driver, { throttle: 0, steer: 0 });
  const path: number[][] = [];
  game.use(controlSystem()).use(physicsSystem(world));
  game.use({
    name: "trail",
    systems: [
      {
        phase: "late",
        run({ world }) {
          const { speed, gear, wheels } = world.singleton(vehicleState);
          path.push([...world.singleton(pose).position, speed, gear, wheels[1].spin]);
        },
      },
    ],
  });
  return { game, id, path };
}

test("Only a linked driver accepts Agent input and replay reproduces wheel and chassis telemetry", async () => {
  const { game, id, path } = await race();
  const catalog = new Catalog();
  catalog.install(controlOperations(game));
  const write = catalog.connect(["write"]),
    read = catalog.connect(["read"]);
  const gas = { id, throttle: 1, steer: 0 };
  assert.equal((await read.invoke("physics.drive", gas)).ok, false);
  assert.equal((await write.invoke("physics.drive", { ...gas, id: 2 })).ok, false);
  assert.equal((await write.invoke("physics.drive", { ...gas, throttle: 1.1 })).ok, false);
  const finish = game.record();
  assert.equal((await write.invoke("physics.drive", gas)).ok, true);
  assert.equal(game.world.singleton(driver).throttle, 0);
  await game.step(135);
  const state = await read.invoke("physics.vehicle", { entities: [id] });
  assert.ok(state.ok);
  assert.match(JSON.stringify(state.value), /grounded/);
  assert.equal(game.world.singleton(driver).throttle, 1);
  game.send({ type: "drive", id, throttle: 0.5, steer: -0.5 });
  await game.step(45);
  const tape = finish();
  assert.ok(game.world.singleton(pose).position[0] > 0.5);
  await game.unuse("physics");
  assert.equal(game.world.has(id, vehicleState), false);
  await game.dispose();
  const replay = await race();
  await replay.game.replay(tape);
  assert.deepEqual(replay.path, path);
  await replay.game.dispose();
});

test("Removing a driver releases held controls without deleting the chassis", async () => {
  const { game, id } = await race();
  try {
    game.send({ type: "drive", id, throttle: 1, steer: 0 });
    await game.step(90);
    const initial = game.world.singleton(vehicleState).speed;
    game.world.remove(id, driver);
    await game.step(100);
    assert.ok(game.world.singleton(vehicleState).speed < initial);
  } finally {
    await game.dispose();
  }
});
