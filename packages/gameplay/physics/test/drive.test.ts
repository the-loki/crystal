import assert from "node:assert/strict";
import { test } from "node:test";
import { Catalog } from "@crystal/agent";
import { Game } from "@crystal/core";
import {
  createPhysics,
  type DriveCommand,
  force,
  interpolateWheels,
  physicsSystem,
  pose,
  previousWheels,
  vehicleState,
} from "@crystal/physics";
import { controlOperations } from "@crystal/physics/agent";
import { controlSystem, driver } from "@crystal/physics/controls";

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

test("Wheel snapshots are opt-in, follow the last two physics steps and never interpolate a rescue", async () => {
  const { game, id } = await race();
  const { world } = game;
  let respawn = false;
  game.use({
    name: "recovery",
    systems: [
      {
        phase: "update",
        run({ events }) {
          if (respawn) events.emit(force, { type: "teleport", id, position: [0, 1, 0] });
        },
      },
    ],
  });
  try {
    assert.equal(interpolateWheels(world, id, 0.3), undefined);
    game.send({ type: "drive", id, throttle: 1, steer: 0 });
    await game.step(60);
    assert.equal(world.has(id, previousWheels), false);
    assert.equal(interpolateWheels(world, id, 0), world.require(id, vehicleState).wheels);
    world.set(id, previousWheels, null);
    await game.step(20);
    const prior = world.require(id, vehicleState).wheels;
    await game.step();
    const current = world.require(id, vehicleState).wheels;
    assert.equal(interpolateWheels(world, id, 0), prior);
    assert.equal(interpolateWheels(world, id, 1), current);
    const middle = interpolateWheels(world, id, 0.5)?.[0];
    assert.ok(middle);
    assert.ok(
      Math.abs(middle.position[1] - (prior[0].position[1] + current[0].position[1]) / 2) < 1e-8,
    );
    const angle = 2 * Math.atan2(middle.rotation[0], middle.rotation[3]);
    const expected = (prior[0].spin + current[0].spin) / 2;
    assert.ok(Math.abs(Math.cos(angle - expected) - 1) < 1e-6);
    assert.throws(() => interpolateWheels(world, id, NaN), RangeError);
    respawn = true;
    await game.step();
    assert.equal(interpolateWheels(world, id, 0.2), world.require(id, vehicleState).wheels);
    respawn = false;
    await game.step();
    assert.ok(world.require(id, previousWheels));
    await game.unuse("physics");
    assert.equal(interpolateWheels(world, id, 0.2), undefined);
    assert.equal(world.require(id, previousWheels), null);
  } finally {
    await game.dispose();
  }
});

test("A fast wheel crosses the spin wrap in the direction of travel while its axle steers", async () => {
  const { game, id } = await race();
  const { world } = game;
  try {
    await game.step();
    const car = world.require(id, vehicleState);
    const wheel = (spin: number, angularVelocity: number, yaw: number) => {
      const s = Math.sin(spin / 2),
        c = Math.cos(spin / 2),
        u = Math.sin(yaw / 2),
        v = Math.cos(yaw / 2);
      return {
        ...car.wheels[0],
        spin,
        angularVelocity,
        steer: yaw,
        rotation: [v * s, u * c, -u * s, v * c] as const,
      };
    };
    for (const direction of [-1, 1]) {
      const turn = direction * Math.PI * 1.4;
      const start = direction * 4;
      const a = wheel(start, turn * 60, 0),
        b = wheel((start + turn) % (2 * Math.PI), 0, 0.2);
      world.set(id, previousWheels, { wheels: [a], dt: 1 / 60 });
      world.set(id, vehicleState, { ...car, wheels: [b] });
      for (const alpha of [0.25, 0.5, 0.75]) {
        const actual = interpolateWheels(world, id, alpha)?.[0];
        assert.ok(actual);
        const expected = wheel(start + turn * alpha, 0, 0.2 * alpha);
        const dot = actual.rotation.reduce((s, x, i) => s + x * expected.rotation[i], 0);
        assert.ok(Math.abs(Math.abs(dot) - 1) < 1e-8);
      }
    }
    await game.unuse("trail");
    world.remove(id, pose);
    await game.step();
    assert.equal(interpolateWheels(world, id, 0.5), undefined);
    assert.equal(world.require(id, previousWheels), null);
  } finally {
    await game.dispose();
  }
});
