import assert from "node:assert/strict";
import { test } from "node:test";
import { type Action, type Binding, InputMap } from "@crystal/input";

function setup(bindings: readonly Binding<string>[]) {
  const log: Action<string>[] = [];
  const map = new InputMap<string>((event) => log.push(event), { deadZone: 0.25 });
  map.add({ name: "play", bindings });
  return { map, log };
}

const left = { control: "key:KeyA", action: "left" } as const;
const pad = (x: number, pressed = false, index = 0) => ({
  index,
  buttons: [{ pressed }],
  axes: [x],
});

test("Aliases and distinct fingers share one action until its last source releases", () => {
  const { map, log } = setup([
    left,
    { control: "key:ArrowLeft", action: "left" },
    { control: "zone:left", action: "left" },
  ]);
  assert.equal(map.press("key:Other"), false);
  assert.equal(map.press("key:KeyA"), true);
  map.press("key:KeyA");
  map.press("key:ArrowLeft");
  map.press("zone:left", "finger-a");
  map.press("zone:left", "finger-b");
  map.release("key:KeyA");
  map.release("finger-b");
  map.release("key:ArrowLeft");
  assert.deepEqual(log, [{ action: "left", value: 1, down: true }]);
  map.release("finger-a");
  map.release("finger-a");
  assert.deepEqual(log[1], { action: "left", value: 0, down: false });
  assert.equal(log.length, 2);
});

test("A modal menu releases held input without firing a new action until a fresh press", () => {
  const { map, log } = setup([left, { control: "button:0", action: "jump" }]);
  map.add({
    name: "menu",
    priority: 10,
    enabled: false,
    exclusive: true,
    bindings: [{ control: "button:0", action: "accept" }],
  });
  map.press("key:KeyA");
  map.sample(1, [pad(0, true)]);
  map.enable("menu", true);
  map.sample(2, [pad(0, true)]);
  assert.equal(map.accepts("key:KeyA"), false);
  map.sample(3, [pad(0, false)]);
  map.sample(4, [pad(0, true)]);
  map.enable("menu", false);
  map.sample(5, [pad(0, true)]);
  map.release("key:KeyA");
  map.sample(6, [pad(0, false)]);
  assert.deepEqual(
    log.map(({ action, value }) => [action, value]),
    [
      ["left", 1],
      ["jump", 1],
      ["left", 0],
      ["jump", 0],
      ["accept", 1],
      ["accept", 0],
    ],
  );
});

test("Higher priority captures only bound controls, rebinding a held control clears its old action", () => {
  const { map, log } = setup([left, { control: "key:Space", action: "jump" }]);
  map.add({ name: "hud", priority: 9, bindings: [{ control: "key:Space", action: "inspect" }] });
  map.press("key:Space");
  map.press("key:KeyA");
  map.rebind("play", "key:KeyA", "key:KeyQ");
  assert.throws(() => map.rebind("play", "key:KeyQ", "key:Space"), /bound/);
  assert.equal(map.press("key:KeyA"), false);
  map.press("key:KeyQ");
  map.remove("hud");
  map.reset();
  assert.deepEqual(
    log.map((x) => [x.action, x.down]),
    [
      ["inspect", true],
      ["left", true],
      ["left", false],
      ["left", true],
      ["inspect", false],
      ["left", false],
    ],
  );
});

test("An analog axis is rescaled outside the dead zone and disconnected slots release their controls", () => {
  const { map, log } = setup([
    { control: "axis:0-", action: "west" },
    { control: "axis:0+", action: "east" },
  ]);
  for (const [i, value] of [0.1, -0.25, 0, Number.NaN].entries()) map.sample(i, [pad(value)]);
  assert.equal(log.length, 0);
  map.sample(4, [pad(0.625)]);
  map.sample(5, [pad(0.625), pad(1, false, 1)]);
  map.sample(6, [pad(0.625), null]);
  map.sample(7, [pad(-1)]);
  map.sample(8, [{ ...pad(-1), connected: false }]);
  assert.deepEqual(
    log.map((x) => [x.action, x.value]),
    [
      ["east", 0.5],
      ["east", 1],
      ["east", 0.5],
      ["east", 0],
      ["west", 1],
      ["west", 0],
    ],
  );
});

test("Hold duration uses fixed simulation ticks and never auto-repeats", () => {
  const { map, log } = setup([{ control: "key:KeyR", action: "restart", holdTicks: 3 }]);
  map.sample(10);
  map.press("key:KeyR");
  map.sample(12);
  map.release("key:KeyR");
  map.press("key:KeyR");
  map.sample(14);
  map.press("key:KeyR");
  assert.equal(log.length, 0);
  map.sample(15);
  map.sample(15);
  map.sample(90);
  map.release("key:KeyR");
  assert.deepEqual(
    log.map((x) => x.down),
    [true, false],
  );
  assert.throws(() => map.sample(80), RangeError);
});

test("Threshold bindings produce digital transitions without repeating on changing analog samples", () => {
  const { map, log } = setup([{ control: "axis:0+", action: "turn", threshold: 0.5 }]);
  for (const [i, axis] of [0.1, 0.6, 0.625, 0.7, 1, 0.5, 0.8, 0.1].entries())
    map.sample(i, [pad(axis)]);
  assert.deepEqual(
    log.map((x) => x.value),
    [1, 0, 1, 0],
  );
});

test("A device swap during the same poll cannot generate a phantom release", () => {
  const { map, log } = setup([{ control: "button:0", action: "confirm" }]);
  map.sample(0, [pad(0, true)]);
  map.sample(1, [null, pad(0, true, 1)]);
  map.sample(2, [null, null]);
  assert.deepEqual(
    log.map((x) => x.value),
    [1, 0],
  );
});

test("Invalid configuration fails before changing active bindings", () => {
  assert.throws(() => new InputMap(() => {}, { deadZone: 1 }), RangeError);
  const { map } = setup([left]);
  assert.throws(() => map.add({ name: "play", bindings: [] }), /duplicate/i);
  assert.throws(() => map.add({ name: "bad", bindings: [left, left] }), /duplicate/i);
  assert.throws(() => map.add({ name: "bad", bindings: [{ ...left, holdTicks: -1 }] }), RangeError);
  assert.throws(() => map.rebind("missing", "key:KeyA", "key:KeyQ"), /unknown/i);
  assert.equal(map.accepts("key:KeyA"), true);
});

test("A focus cancellation releases everything and a displaced stick cannot resume until neutral", () => {
  const { map, log } = setup([left, { control: "axis:0+", action: "east" }]);
  map.press("key:KeyA");
  map.sample(1, [pad(1)]);
  map.cancel();
  map.sample(3, [pad(0.9)]);
  assert.equal(log.length, 4);
  map.sample(4, [pad(0)]);
  map.sample(5, [pad(0.9)]);
  map.disconnect(0);
  assert.deepEqual(
    log.map((event) => event.down),
    [true, true, false, false, true, false],
  );
});
