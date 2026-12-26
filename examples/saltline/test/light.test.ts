import assert from "node:assert/strict";
import { test } from "node:test";
import { coastLight } from "../light.ts";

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
