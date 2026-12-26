import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { createClimate } from "../climate.ts";
import { conditions, discharge, front, thunder } from "../front.ts";

test("Strike locations follow the height field and falloff has a single peak in every cycle", () => {
  const storm = front((x, z) => 200 + x * 0.04 + z * 0.001);
  let peaks = 0,
    falling = false,
    last = 0;
  const seeds = new Set<number>();
  for (let k = 0; k < 60 * 42; k++) {
    const time = k / 60;
    const flash = storm.at(time);
    if (!flash) {
      last = 0;
      falling = false;
      continue;
    }
    const {
      strength,
      point: [x, y, z],
      seed,
    } = flash;
    assert.equal(y, 200 + x * 0.04 + z * 0.001);
    assert.ok(strength >= 0 && strength <= 1);
    assert.deepEqual(flash, storm.at(time));
    seeds.add(seed);
    if (strength < last && !falling) {
      peaks++;
      falling = true;
    }
    if (falling) assert.ok(strength <= last);
    last = strength;
  }
  assert.equal(peaks, seeds.size);
  assert.ok(peaks >= 6);
  assert.equal(storm.at(0), undefined);
  assert.notEqual(storm.at(4.24)?.seed, storm.at(46.24)?.seed);
  assert.ok(storm.at(124.1)?.strength);
});

test("An approaching observer hears each flash once when the wave reaches it, independently of render cadence", async () => {
  async function fly(speed: number) {
    const game = new Game({ hz: 60 });
    const climate = createClimate(game.world, new Memory(), () => 1550);
    const start = climate.front.at(4.22);
    if (!start) throw Error("Missing discharge");
    const [x, y, z] = start.point;
    const visible: number[] = [],
      audible: number[] = [];
    const first = 4.2;
    game.use({
      name: "tester",
      systems: [
        {
          phase: "update",
          run({ dt, tick }) {
            climate.follow([x + 686 - speed * Math.max(0, tick * dt - first), y, z]);
          },
        },
        ...climate.systems,
        {
          phase: "late",
          run({ tick, events }) {
            for (const { value } of events.read(discharge))
              if (value.seed === start.seed) visible.push(tick);
            for (const { value } of events.read(thunder))
              if (value.seed === start.seed) audible.push(tick);
          },
        },
      ],
    });
    await game.step(260);
    assert.ok(game.world.singleton(conditions).rain > 0.7);
    await game.step(170);
    assert.equal(game.world.singleton(conditions).pending.length, 0);
    await game.dispose();
    climate.destroy();
    assert.equal(game.world.query(conditions).size, 0);
    return { visible, audible };
  }
  assert.deepEqual(await fly(0), { visible: [252], audible: [372] });
  assert.deepEqual(await fly(245), { visible: [252], audible: [322] });
});

test("The public forecast separates the observer's pending thunder from a remote weather sample", () => {
  const memory = new Memory();
  const game = new Game();
  const sky = createClimate(game.world, memory);
  try {
    const eye = [12804, 1928, -1552] as const;
    const layer = game.world.singleton(conditions);
    layer.time = 4.25;
    layer.pending.push({ time: 4.2, point: eye, seed: 0 });
    const here = sky.report(eye);
    assert.ok(here.strike && here.strike.strength > 0.7);
    assert.ok(here.wind > 0.45);
    assert.equal(here.pending, 1);
    assert.equal(sky.report([0, 100, 300]).strike, undefined);
    assert.equal(sky.report([0, 100, 300]).pending, 1);
    layer.time += 1;
    assert.equal(sky.report(eye).strike, undefined);
  } finally {
    sky.destroy();
  }
});
