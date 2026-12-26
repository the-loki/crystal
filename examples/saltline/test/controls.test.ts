import assert from "node:assert/strict";
import { test } from "node:test";
import { validate } from "@crystal/agent";
import { raceCommand } from "../commands.ts";
import { raceBindings } from "../controls.ts";
import { coast, type RaceInput } from "../race.ts";

test("keyboard and simultaneous touches use the same analog pedal state and cancel cleanly", () => {
  const inputs: RaceInput[] = [];
  let pauses = 0;
  const map = raceBindings(
    (action) => inputs.push(action),
    () => pauses++,
  );
  map.press("key:KeyW");
  map.press("zone:left", "finger1");
  map.press("key:Space");
  map.press("zone:gas", "finger2");
  map.release("key:KeyW");
  assert.deepEqual(inputs.at(-1), { ...coast, gas: 1, boost: true, left: 1 });
  map.press("key:KeyD");
  assert.deepEqual(inputs.at(-1), { ...coast, gas: 1, boost: true, left: 0 });
  map.cancel();
  assert.deepEqual(inputs.at(-1), coast);
  map.press("key:Escape");
  map.release("key:Escape");
  assert.equal(pauses, 1);
  for (const [key, type] of [
    ["Enter", "launch"],
    ["KeyR", "recover"],
    ["KeyC", "camera"],
    ["KeyX", "restart"],
    ["KeyH", "hud"],
    ["KeyM", "assist"],
  ]) {
    map.press(`key:${key}`);
    map.release(`key:${key}`);
    assert.deepEqual(inputs.at(-1), { type });
  }
  for (const cmd of inputs) assert.equal(validate(raceCommand, cmd), undefined);
});
test("race tapes reject unbounded steering, malformed look and non-driving commands", () => {
  for (const bad of [
    { ...coast, gas: 1.2 },
    { ...coast, brake: -0.05 },
    { ...coast, left: NaN },
    { type: "look", yaw: 0, pitch: -4 },
    { type: "teleport" },
    { type: "boost" },
    { type: "launch", arg: 0 },
  ])
    assert.ok(validate(raceCommand, bad));
});
