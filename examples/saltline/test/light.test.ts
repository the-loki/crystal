import assert from "node:assert/strict";
import { test } from "node:test";
import { coastLight, coastMist } from "../light.ts";

test("the evening race starts with low western sunlight and a sky for the reflections", () => {
  const light = coastLight("");
  assert.deepEqual(light, coastLight("evening"));
  assert.deepEqual(light, coastLight("unknown"));
  const {
    sunDirection: [west, up],
    clouds,
  } = light.sky;
  assert.ok(west < 0 && up > 0 && up < 0.3);
  assert.ok(clouds.coverage > 0 && clouds.coverage < 0.5);
});

test("dawn and midday change the lighting direction and exposure without carrying state between races", () => {
  const dawn = coastLight("dawn"),
    day = coastLight("day");
  assert.ok(day.sky.sunDirection[1] > 0.5);
  assert.ok(dawn.sky.sunDirection[2] < 0 && dawn.sky.sunDirection[1] < 0.16);
  assert.ok(dawn.grade.stops > day.grade.stops);
  assert.deepEqual(dawn, coastLight("dawn"));
});

test("the evening cloud deck reaches the horizon above low sea spray and a slower fading haze", () => {
  const sky = coastLight("evening").sky;
  assert.ok("horizon" in sky && sky.horizon === "planet");
  assert.ok(sky.clouds.convection > 0 && sky.clouds.cirrus > 0 && sky.clouds.distance >= 50000);
  const [haze, spray] = coastMist.layers;
  assert.ok(haze.density > 0 && spray.density > 0);
  assert.ok(haze.height > spray.height && haze.falloff < spray.falloff);
  assert.ok(coastMist.distance >= 2500 && !coastMist.sky);
});
