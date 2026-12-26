import assert from "node:assert/strict";
import { test } from "node:test";
import { validate } from "@crystal/agent";
import { Game } from "@crystal/core";
import { Memory } from "@crystal/resources";
import { sun } from "../../atmosphere.ts";
import { surveyCommand } from "../../commands.ts";
import { flightBindings } from "../../controls.ts";
import { itinerary, stand } from "../../survey/route.ts";
import type { SurveyInput } from "../../survey/state.ts";
import { createClimate } from "../climate.ts";
import { discharge, thunder } from "../front.ts";
import { forecast } from "../sky.ts";

function station() {
  const game = new Game<SurveyInput>({ hz: 60 });
  const sky = createClimate(game.world, new Memory(), () => 1820);
  const counts = { thunder: 0, discharge: 0 };
  game.use({
    name: "clock",
    systems: [
      ...sky.systems,
      {
        phase: "late",
        run({ events }) {
          counts.thunder += events.read(thunder).length;
          counts.discharge += events.read(discharge).length;
        },
      },
    ],
    dispose: sky.destroy,
  });
  sky.follow(stand);
  return { game, sky, counts };
}

test("A time lapse crosses midnight, and a manual interruption follows the shorter arc from the current sky", async () => {
  const { game, sky } = station();
  const read = () => sky.report(stand);
  const spatial = () => forecast(sky.sample(stand), 0);
  const normal = spatial();
  assert.deepEqual(normal.sky.sunDirection, sun);
  assert.equal(read().hour, 17);
  assert.equal(read().sun, "golden");
  game.send({ type: "sun", preset: "night" });
  await game.step(90);
  const between = read().hour;
  assert.ok(between > 19 && between < 22);
  game.send({ type: "sun", preset: "dusk" });
  await game.step();
  assert.ok(Math.abs(read().hour - between) < 0.01);
  await game.step(179);
  assert.equal(read().hour, 18);
  assert.ok(Math.abs(spatial().sky.sunDirection[1]) < 0.03);
  game.send({ type: "sun", preset: "night" });
  await game.step(180);
  assert.equal(read().hour, 0);
  assert.ok(spatial().sky.sunDirection[1] < -0.4);
  assert.ok(spatial().sky.moonIntensity > 0 && spatial().sky.stars > 0);
  assert.ok(spatial().post.exposure > normal.post.exposure);
  assert.ok(spatial().sky.upper > 0 && normal.sky.upper === 0);
  const transit = forecast(sky.sample(stand), 1, 0.5);
  assert.deepEqual(transit.sky.sunDirection, sun);
  assert.equal(transit.sky.moonIntensity, 0);
  game.send({ type: "sun", preset: "cycle" });
  await game.step(3600);
  assert.ok(Math.abs(read().hour - 6) < 1e-7);
  await game.step(10800);
  assert.ok(Math.abs(read().hour - 24) < 1e-7 || Math.abs(read().hour) < 1e-7);
  game.send({ type: "restart" });
  await game.step();
  assert.deepEqual(spatial(), normal);
  await game.dispose();
});

test("Local rain and dune dust give way to a blended override, with no mountain flash at a distant airfield", async () => {
  const { game, sky, counts } = station();
  const high = itinerary[2].target;
  const dune = itinerary[1].target;
  const low = sky.sample(stand);
  const ridge = sky.sample(high);
  assert.ok(ridge.rain > 0.9 && sky.sample(dune).sand > 0.88);
  game.send({ type: "weather", preset: "rain" });
  await game.step(60);
  assert.ok(Math.abs(sky.sample(stand).rain - 0.5) < 0.001);
  assert.ok(Math.abs(sky.sample(dune).sand - 0.5) < 0.001);
  await game.step(195);
  assert.equal(sky.report(stand).weather, "rain");
  assert.equal(sky.sample(stand).rain, 1);
  assert.equal(sky.sample(dune).sand, 0);
  assert.equal(sky.report(stand).strike, undefined);
  assert.ok(sky.report(high).strike);
  const wet = sky.sample(high);
  game.send({ type: "weather", preset: "clear" });
  await game.step(60);
  const half = sky.sample(high);
  assert.ok(half.rain > 0 && half.rain < wet.rain);
  game.send({ type: "weather", preset: "dust" });
  await game.step();
  assert.ok(Math.abs(sky.sample(high).rain - half.rain) < 0.001);
  await game.step(119);
  assert.equal(sky.sample(stand).sand, 1);
  assert.equal(sky.sample(high).rain, 0);
  const count = counts.discharge;
  sky.follow(high);
  await game.step(360);
  assert.equal(counts.discharge, count);
  game.send({ type: "weather", preset: "local" });
  await game.step(120);
  assert.deepEqual(sky.sample(stand), low);
  assert.deepEqual(sky.sample(high), ridge);
  await game.dispose();
});

test("Keyboard, taps and typed agent actions share the recording schema and cycle the two sets of presets independently", async () => {
  const { game, sky } = station();
  const inputs: SurveyInput[] = [];
  const map = flightBindings(
    (i) => {
      inputs.push(i);
      game.send(i);
    },
    () => {},
  );
  for (const control of ["key:KeyN", "zone:sun", "key:KeyB", "zone:weather"] as const) {
    map.press(control);
    map.release(control);
  }
  assert.deepEqual(inputs, [
    { type: "sun" },
    { type: "sun" },
    { type: "weather" },
    { type: "weather" },
  ]);
  for (const input of [
    ...inputs,
    { type: "sun", preset: "cycle" },
    { type: "weather", preset: "mist" },
  ])
    assert.equal(validate(surveyCommand, input), undefined);
  for (const bad of [
    { type: "sun", preset: "mist" },
    { type: "sun", hour: 25 },
    { type: "weather", preset: "noon" },
  ])
    assert.ok(validate(surveyCommand, bad));
  await game.step(180);
  assert.equal(sky.report(stand).sun, "night");
  assert.equal(sky.report(stand).weather, "rain");
  game.send({ type: "weather", preset: "mist" });
  await game.step(120);
  assert.equal(sky.report(stand).mist, 1);
  game.send({ type: "restart" });
  await game.step();
  assert.equal(sky.report(stand).weather, "local");
  await game.dispose();
});
