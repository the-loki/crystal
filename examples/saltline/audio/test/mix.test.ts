import assert from "node:assert/strict";
import { test } from "node:test";
import type { Sound } from "@crystal/audio";
import { Game } from "@crystal/core";
import { force, type VehicleState, vehicleState } from "@crystal/physics";
import {
  coast,
  cue,
  driver,
  type RaceInput,
  type RaceStep,
  race,
  racer,
  session,
} from "../../field.ts";
import { createDirector, type Layer } from "../mix.ts";

function fixture(before: (step: RaceStep) => void = () => {}) {
  const game = new Game<RaceInput>();
  const cars = [game.world.create(), game.world.create()];
  const drivers = cars.map((id, i) => {
    const row = driver(i);
    game.world.set(id, racer, row);
    return row;
  });
  const data: VehicleState[] = cars.map((id) => ({
    id,
    gear: 0,
    rpm: 1000,
    velocity: [0, 0, 0],
    grounded: 4,
    speed: 0,
    steer: 0,
    wheels: [],
  }));
  cars.forEach((id, i) => {
    game.world.set(id, vehicleState, data[i]);
  });
  const s = session(cars, game.world.create());
  game.world.set(game.world.create(), race, s);
  const shots: Sound[] = [];
  const voices = new Map<Layer, { volume: number; rate: number; pan: number }>();
  const director = createDirector();
  game.use({
    name: "mix",
    systems: [
      {
        phase: "late",
        run(step) {
          before(step);
          director(
            step,
            (req) => shots.push(req),
            (layer, volume, rate = 1, pan = 0) => {
              assert.ok(
                volume >= 0 && volume <= 1 && rate >= 0.125 && rate <= 8 && Math.abs(pan) <= 1,
              );
              voices.set(layer, { volume, rate, pan });
            },
          );
        },
      },
    ],
  });
  function get(id: Layer) {
    const value = voices.get(id);
    assert.ok(value);
    return value;
  }
  return { s, game, shots, data, drivers, get };
}

test("Jolt gear changes cut the engine once, airborne wheels stop scrubbing, and idle returns on restart", async () => {
  let throttle = 0;
  const { s, game, shots, data, drivers, get } = fixture(({ events, world }) =>
    events.emit(force, { id: world.singleton(race).cars[0], type: "drive", throttle, steer: 0 }),
  );
  try {
    await game.step(4);
    assert.ok(get("idle").volume > 0 && get("rpm").volume === 0);
    s.phase = "race";
    s.control = { ...coast, gas: 1, handbrake: true };
    Object.assign(drivers[0], { drift: 0.2, speed: 25, boost: 1 });
    Object.assign(data[0], { gear: 1, rpm: 4200, speed: 25 });
    await game.step(12);
    const coastVolume = get("rpm").volume;
    throttle = 1;
    await game.step(12);
    assert.ok(get("rpm").volume > coastVolume);
    assert.ok(get("rubber").volume > 0 && get("jet").volume > 0);
    assert.equal(get("rpm").rate, 1);
    data[0].gear = 2;
    data[0].grounded = 0;
    const full = get("rpm").volume;
    await game.step(2);
    assert.ok(get("rpm").volume < full);
    assert.equal(get("rubber").volume, 0);
    assert.equal(get("road").volume, 0);
    await game.step(40);
    assert.deepEqual(
      shots.map((r) => r.clip),
      ["shift"],
    );
    s.phase = "showcase";
    await game.step(3);
    assert.equal(get("rpm").volume, 0);
    assert.equal(get("jet").volume, 0);
  } finally {
    await game.dispose();
  }
});

test("left rivals pan left and pitch falls as the player passes them", async () => {
  const { s, game, drivers, data, get } = fixture();
  try {
    s.phase = "race";
    Object.assign(drivers[0], { distance: 20, speed: 50 });
    Object.assign(drivers[1], { distance: 28, lane: 3.5, speed: 30 });
    data[1].rpm = 4200;
    await game.step(4);
    const ahead = get("rival1");
    assert.ok(ahead.pan < 0 && ahead.volume > 0);
    drivers[1].distance = 12;
    await game.step(4);
    assert.ok(get("rival1").rate < ahead.rate);
    drivers[1].distance = 160;
    await game.step(4);
    assert.equal(get("rival1").volume, 0);
  } finally {
    await game.dispose();
  }
});

test("contact bursts are debounced, gate chains rise and the finish supersedes a same-step split", async () => {
  const { s, game, shots, drivers } = fixture(({ tick, events }) => {
    if (tick < 5) events.emit(cue, "bump");
    if (tick === 2 || tick === 8) events.emit(cue, "charge");
    if (tick === 9) {
      events.emit(cue, "split");
      events.emit(cue, "finish");
    }
  });
  try {
    s.phase = "race";
    drivers[0].speed = 40;
    drivers[0].chain = 1;
    await game.step(5);
    drivers[0].chain = 3;
    await game.step(4);
    assert.deepEqual(
      shots.map((x) => x.clip),
      ["bump", "charge", "charge", "finish"],
    );
    assert.ok(Number(shots[1].rate) < Number(shots[2].rate));
  } finally {
    await game.dispose();
  }
});
