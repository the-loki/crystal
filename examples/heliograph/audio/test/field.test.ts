import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { initial } from "../../flight/state.ts";
import { run, trainAt } from "../../rail/traffic.ts";
import { stand } from "../../survey/route.ts";
import { start } from "../../survey/state.ts";
import { type Spot, views } from "../../tour/views.ts";
import { ear } from "../ear.ts";
import { field } from "../field.ts";

const clear = { sand: 0, rain: 0 };
function sample(id: Spot, tick = 8401) {
  const s = start(new Game().world.create(), [], stand);
  const v = views.find((v) => v.id === id);
  assert.ok(v);
  s.tour = { id, frame: v.frames / 2, playing: true, lighting: true };
  return ear(s, initial(0, 0, true), stand, tick, 1 / 60, 17);
}
function fixed(position: Vec3, hour = 16) {
  return { ...sample("lock"), position, hour, velocity: [0, 0, 0] as Vec3 };
}
test("Tour and flight use the same physical locations, with a small concurrent voice budget", () => {
  for (const [id, expected] of [
    ["cascade", "plunge"],
    ["spray", "spray"],
    ["pools", "wash"],
    ["lock", "sluice"],
    ["harbour", "winch"],
    ["market", "arcade"],
    ["freight", "axles"],
    ["bridge", "gust"],
    ["vanes", "winch"],
    ["curtain", "wash"],
  ] as const) {
    const e = sample(id);
    const simulated = field(e, clear, 8401);
    assert.ok(
      simulated.layers.some((x) => x.clip === expected && x.volume > 0.018),
      JSON.stringify({ id, expected, simulated }),
    );
    const overflight = field({ ...e, velocity: [200, 0, 0] }, clear, 8401);
    assert.deepEqual(
      simulated.layers.map((x) => x.clip),
      overflight.layers.map((x) => x.clip),
    );
  }
  const silent = field(fixed([14000, 4000, 14000]), clear, 8401);
  assert.equal(silent.layers.length, 0);
});

test("Rail noise follows moving wheelsets, reacts to speed and falls silent on the stationary platform", () => {
  const car = trainAt(140, 12);
  const [x, y, z] = car.position;
  const observer = fixed([x, y + 9, z + 54]);
  const now = field(observer, clear, 8401);
  const bogie = now.layers.find((b) => b.clip === "axles");
  assert.ok(bogie);
  assert.ok(Math.abs(bogie.position[0] - x) < 25);
  assert.ok(bogie.volume > 0.12);
  const waiting = run(55);
  assert.equal(waiting.speed, 0);
  const [u, v, w] = trainAt(55, 2).position;
  const still = field({ ...fixed([u, v + 2, w + 15]), time: 55 }, clear, 3301);
  assert.ok(!still.layers.some((b) => b.clip === "axles"));
  assert.ok(still.layers.some((b) => b.clip === "traction"));
});

test("Wet reeds, daylight birds, night insects and weather are tied to the shoreline rather than the camera name", () => {
  const p: Vec3 = [6025, 71, 11855],
    day = fixed(p),
    night = fixed(p, 0);
  const dry = field(day, clear, 112);
  assert.ok(dry.layers.some((b) => b.clip === "reeds"));
  const dark = field(night, clear, 112);
  assert.ok(dark.layers.some((b) => b.clip === "insects"));
  assert.ok(!dry.layers.some((b) => b.clip === "insects"));
  const heard: number[] = [];
  for (let tick = 1; tick < 1800; tick += 3) {
    const events = field(day, clear, tick).events;
    if (events.some((e) => e.clip === "bird")) heard.push(tick);
    assert.ok(!field(night, clear, tick).events.some((e) => e.clip === "bird"));
  }
  assert.ok(heard.length > 3 && heard.length < 17, JSON.stringify(heard));
  assert.ok(new Set(heard.slice(1).map((t, i) => t - heard[i])).size > 2);
  const dust = field(day, { sand: 1, rain: 0 }, 112);
  assert.ok(dust.wind > dry.wind);
  assert.ok(!field(fixed([6025, 1700, 11855]), clear, 112).layers.length);
});

test("All tour layers, cues and weather are deterministic, budgeted, finite and spatial", () => {
  for (const { id } of views) {
    const e = sample(id);
    for (let tick = 1; tick < 720; tick += 3) {
      const a = field(e, clear, tick);
      assert.deepEqual(a, field(e, clear, tick));
      assert.ok(a.layers.length <= 4 && a.events.length <= 2);
      assert.ok(new Set(a.layers.map((x) => x.clip)).size === a.layers.length);
      for (const x of [...a.layers, ...a.events]) {
        assert.ok(
          x.volume > 0 && x.volume <= 0.72 && x.rate > 0.125 && x.rate < 3 && Math.abs(x.pan) <= 1,
        );
        assert.ok(x.position.every(Number.isFinite));
      }
    }
  }
});

test("The covered bazaar attenuates distant water and brings stall transients to both sides of the alley", () => {
  const e = sample("market");
  const middle = field(e, clear, 1);
  const wet = middle.layers.filter((x) => x.clip === "wash" || x.clip === "sluice");
  assert.ok(
    wet.every((v) => v.volume < 0.05),
    JSON.stringify(wet),
  );
  const ambient = middle.layers.find((x) => x.clip === "arcade");
  assert.ok(ambient && ambient.volume > 0.22);
  const pans = [];
  for (let t = 1; t < 2160; t += 3) {
    for (const v of field(e, clear, t).events)
      if (v.clip === "crockery" && v.volume > 0.05) pans.push(v.pan);
  }
  assert.ok(pans.some((p) => p > 0.2) && pans.some((p) => p < -0.2), JSON.stringify(pans));
});

test("A passing wetland flock and flange friction use local, non-periodic one-shots", () => {
  const marsh = fixed([6025, 72, 11860]);
  const train = sample("freight");
  let waterfowl = 0,
    steel = 0;
  for (let tick = 1; tick < 2000; tick += 3) {
    if (field(marsh, clear, tick).events.some((e) => e.clip === "coot")) waterfowl++;
    if (field(train, clear, tick).events.some((e) => e.clip === "flange")) steel++;
  }
  assert.ok(waterfowl > 1 && waterfowl < 9);
  assert.ok(steel > 1 && steel < 12);
});

test("Wind fills the span of the main bridge without pinning a broadband gust to one ear", () => {
  const scene = field(sample("vanes"), clear, 132);
  const gust = scene.layers.find((v) => v.clip === "gust");
  assert.ok(gust && Math.abs(gust.pan) < 0.42);
});
