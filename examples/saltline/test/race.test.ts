import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { createPhysics, force, physicsSystem, pose, vehicleState } from "@crystal/physics";
import {
  coast,
  cue,
  driving,
  gates,
  launchTime,
  type RaceInput,
  race,
  racer,
  startGrid,
} from "../race.ts";
import { courseLength, station, trackPosition } from "../road.ts";

async function instance() {
  const game = new Game<RaceInput>();
  const grid = startGrid(game.world);
  const solver = await createPhysics(grid.physics);
  game.use(physicsSystem(solver)).use(driving);
  const id = grid.cars[0];
  const read = () => ({
    driver: game.world.require(id, racer),
    state: game.world.singleton(race),
    telemetry: game.world.require(id, vehicleState),
    position: game.world.require(id, pose).position,
  });
  return { game, grid, read };
}
const pedal = { ...coast, gas: 1 };
test("the starting grid holds and W starts a race with four independent opponents", async () => {
  const { game, read, grid } = await instance();
  try {
    await game.step(180);
    assert.equal(grid.cars.length, 5);
    assert.equal(read().state.phase, "showcase");
    assert.ok(Math.abs(station(read().position)) < 0.2);
    assert.equal(read().telemetry.grounded, 4);
    game.send(pedal);
    await game.step(120);
    assert.equal(read().state.phase, "countdown");
    assert.ok(Math.abs(read().telemetry.speed) < 0.5);
    await game.step(225);
    assert.equal(read().state.phase, "race");
    assert.ok(read().telemetry.speed > 15);
    assert.equal(read().driver.place, 5);
    const before = read().driver.charge;
    game.send({ ...pedal, left: 1, boost: true });
    await game.step(38);
    assert.ok(read().driver.charge < before);
    assert.ok(read().driver.lane > 0.65);
    game.send({ ...coast, brake: 1 });
    await game.step(176);
    assert.ok(read().telemetry.speed < 3);
    game.send({ type: "restart" });
    await game.step(10);
    assert.equal(read().state.phase, "showcase");
    assert.ok(Math.abs(read().driver.distance) < 0.25);
  } finally {
    await game.dispose();
  }
});

test("a complete assisted drive goes through all sectors under Jolt contact", async () => {
  const { game, grid, read } = await instance();
  try {
    game.send({ ...pedal, boost: true });
    await game.step(launchTime * 60);
    let worst = 0,
      airborne = 0;
    for (let n = 0; n < 125; n++) {
      await game.step(30);
      const { driver, state, telemetry } = read();
      if (state.phase === "finish") break;
      worst = Math.max(worst, Math.abs(driver.lane));
      if (telemetry.grounded === 0) airborne++;
    }
    const { driver, state } = read();
    assert.ok(driver.distance >= courseLength, JSON.stringify(driver));
    assert.ok(worst < 2.25, `wandered ${worst}`);
    assert.ok(airborne < 3);
    assert.equal(state.phase, "finish");
    assert.ok(state.splits.length >= 3 && state.elapsed < 55 && state.elapsed > 20);
    for (const other of grid.cars.slice(1))
      assert.ok(game.world.require(other, racer).distance > 1260, "stranded rival");
    const result = state.elapsed;
    await game.step(90);
    assert.equal(state.elapsed, result);
  } finally {
    await game.dispose();
  }
});

test("agent commands, recovery and steering replay through the same ECS control stream", async () => {
  const { game, read } = await instance();
  const end = game.record();
  try {
    game.send(pedal);
    await game.step(272);
    game.send({ ...pedal, left: -0.6 });
    await game.step(53);
    game.send({ type: "recover" });
    game.send(pedal);
    await game.step(2);
    const { driver } = read();
    assert.ok(Math.abs(driver.lane) < 0.3);
    assert.equal(driver.recoveries, 1);
    await game.step(122);
    const replay = await instance();
    try {
      await replay.game.replay(end());
      assert.deepEqual(replay.read(), read());
    } finally {
      await replay.game.dispose();
    }
  } finally {
    await game.dispose();
  }
});

test("a passive center line run cannot beat both lead rivals and never earns a gate chain", async () => {
  const { game, read, grid } = await instance();
  try {
    game.send(pedal);
    await game.step(60 * 53);
    const { state, driver } = read();
    assert.equal(state.phase, "finish");
    assert.ok(driver.place >= 3, `position ${driver.place}`);
    assert.equal(driver.gates, 1);
    assert.equal(driver.recoveries, 0);
    for (const id of grid.cars.slice(1)) {
      const other = game.world.require(id, racer);
      assert.ok(other.done > 0 && other.recoveries === 0);
    }
  } finally {
    await game.dispose();
  }
});

test("a controlled gate-to-gate run maintains contact on the bridge and wins on merit", async () => {
  const { game, read } = await instance();
  let air = 0,
    hits = 0;
  game.use({
    name: "impact-observer",
    systems: [
      {
        phase: "late",
        run({ events }) {
          hits += events.read(cue).filter((e) => e.value === "bump").length;
        },
      },
    ],
  });
  try {
    game.send({ ...pedal, boost: true });
    let prev = 0;
    let lastPass = 0;
    for (let n = 0; n < 60 * 50; n++) {
      await game.step();
      const { state, driver: r, telemetry } = read();
      if (state.phase === "finish") break;
      if (r.place > 1) lastPass = r.distance;
      if (telemetry.grounded < 3) air++;
      const next = gates[r.lastGate + 1];
      if (!next || r.distance < 65) continue;
      const target = next[1];
      const left = Math.abs(target - r.goal) > 0.08 ? Math.sign(target - r.goal) : 0;
      if (prev !== left) {
        game.send({ ...pedal, boost: true, left });
        prev = left;
      }
    }
    const { driver: r, state } = read();
    const run = JSON.stringify({ hits, air, gates: r.gates, time: state.elapsed });
    assert.equal(state.phase, "finish", run);
    assert.equal(r.place, 1, run);
    assert.ok(lastPass > 900, `The last passing battle was already over at ${lastPass}m`);
    assert.equal(r.chain, gates.length, run);
    assert.equal(hits, 0, run);
    assert.ok(air < 64, run);
    assert.equal(r.recoveries, 0, run);
  } finally {
    await game.dispose();
  }
});

test("an ejected chassis cannot skip a sector and the recovery puts it back on the deck", async () => {
  const { game, grid, read } = await instance();
  game.use({
    name: "ejection",
    systems: [
      {
        phase: "update",
        run({ events, tick }) {
          if (tick === 300)
            events.emit(force, {
              type: "teleport",
              id: grid.cars[0],
              position: trackPosition(1838, -22, -8),
            });
        },
      },
    ],
  });
  try {
    game.send(pedal);
    await game.step(340);
    const { driver: r, state, telemetry } = read();
    assert.equal(r.recoveries, 1);
    assert.equal(state.phase, "race");
    assert.equal(state.splits.length, 0);
    assert.ok(r.distance < 50 && Math.abs(r.lane) < 1);
    assert.equal(telemetry.grounded, 4);
  } finally {
    await game.dispose();
  }
});

test("the transponder and HUD share the exact finish-line crossing time for every driver", async () => {
  const { game, grid, read } = await instance();
  const gaps: number[] = [];
  const passed = new Set<number>();
  const before = grid.cars.map((id) => game.world.require(id, racer).distance);
  let prior = 0;
  game.use({
    name: "timing-loop",
    systems: [
      {
        phase: "late",
        run({ world, dt }) {
          const state = world.singleton(race);
          if (state.phase === "countdown") return;
          grid.cars.forEach((id, i) => {
            const r = world.require(id, racer);
            if (r.done && !passed.has(id)) {
              passed.add(id);
              const crossing = prior + (dt * (courseLength - before[i])) / (r.distance - before[i]);
              gaps.push(Math.abs(r.done - r.penalty - crossing));
            }
            before[i] = r.distance;
          });
          prior += dt;
        },
      },
    ],
  });
  try {
    game.send({ ...pedal, boost: true });
    await game.step(60 * 52);
    const { state, driver } = read();
    assert.equal(gaps.length, grid.cars.length);
    assert.deepEqual(
      gaps.map((x) => Math.round(x * 1e6)),
      [0, 0, 0, 0, 0],
    );
    assert.equal(state.elapsed + driver.penalty, driver.done);
  } finally {
    await game.dispose();
  }
});
