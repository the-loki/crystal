import assert from "node:assert/strict";
import { test } from "node:test";
import { validate } from "@crystal/agent";
import { Game } from "@crystal/core";
import { surveyCommand } from "../commands.ts";
import { bindChart, flightBindings, lookAt } from "../controls.ts";
import { stand } from "../survey/route.ts";
import { rest, type SurveyInput, start } from "../survey/state.ts";
import { allowsRock } from "../terrain/rocks.ts";

test("Keyboard, touch and gamepad share axes and the scan needs a release", () => {
  const seen: SurveyInput[] = [];
  let pauses = 0;
  const map = flightBindings(
    (i) => seen.push(i),
    () => pauses++,
  );
  map.press("key:KeyW");
  map.press("zone:right", "finger1");
  map.press("zone:up", "finger2");
  map.press("key:ShiftRight");
  assert.deepEqual(seen.at(-1), {
    type: "axes",
    ...rest(),
    thrust: 1,
    turn: 1,
    lift: 1,
    boost: true,
  });
  map.press("key:KeyA");
  assert.deepEqual(seen.at(-1), { type: "axes", ...rest(), thrust: 1, lift: 1, boost: true });
  map.cancel();
  assert.deepEqual(seen.at(-1), { type: "axes", ...rest() });
  map.press("key:Space");
  map.press("zone:scan", "finger3");
  map.release("key:Space");
  assert.deepEqual(seen.at(-1), { type: "scan", down: true });
  map.release("finger3");
  assert.deepEqual(seen.at(-1), { type: "scan", down: false });
  map.sample(9, [
    { index: 2, connected: true, buttons: [{ pressed: true }], axes: [0.6, -1, 0.72, 0.1] },
  ]);
  assert.ok(seen.some((i) => i.type === "axes" && Math.abs(i.turn - 0.5) < 0.001 && i.pitch === 1));
  assert.ok(seen.some((i) => i.type === "look" && i.yaw > 1 && i.pitch === 0));
  const beforeDisconnect = seen.length;
  map.disconnect(2);
  assert.ok(seen.slice(beforeDisconnect).some((i) => i.type === "scan" && !i.down));
  map.press("key:Escape");
  map.release("key:Escape");
  assert.equal(pauses, 1);
  for (const [key, type] of Object.entries({
    Enter: "launch",
    KeyF: "guide",
    KeyC: "camera",
    KeyH: "hud",
    KeyM: "map",
    KeyR: "recover",
    KeyX: "restart",
    KeyG: "assist",
    KeyT: "roam",
    KeyK: "scope",
    KeyJ: "tour",
    Comma: "lastView",
    Period: "nextView",
    BracketLeft: "previous",
    BracketRight: "next",
    Backslash: "divide",
    KeyY: "resolution",
    KeyU: "fog",
    KeyI: "ao",
    KeyO: "bloom",
    KeyL: "exposure",
  })) {
    map.press(`key:${key}`);
    map.release(`key:${key}`);
    assert.deepEqual(seen.at(-1), { type });
  }
  for (const cmd of [...seen, lookAt(-20, 20), lookAt(1.2, -1.87)])
    assert.equal(validate(surveyCommand, cmd), undefined);
});
test("Player commands exclude debug jumps, impossible axes and unknown inputs", () => {
  assert.equal(
    validate(surveyCommand, { type: "view", id: "freight", progress: 0.5, playing: false }),
    undefined,
  );
  for (const bad of [
    { type: "view", id: "harbour", progress: 1.1 },
    { type: "view", id: "custom", progress: 0.5 },
    { type: "jump", warp: { position: [0, 600, 0], heading: 0 } },
    { type: "look", yaw: 0, pitch: 2 },
    { type: "axes", ...rest(), turn: NaN },
    { type: "axes", ...rest(), thrust: -1 },
    { type: "scan", down: 1 },
    { type: "roam", grade: "S" },
  ])
    assert.ok(validate(surveyCommand, bad));
});
test("The terminal spur and its cargo berth keep a clear margin for scenery cells", () => {
  assert.equal(allowsRock(8304, -1642, 14), false);
  assert.equal(allowsRock(8338, -1642, 16), false);
  assert.equal(allowsRock(8352, -1642, 16), true);
});
test("The map, a digit and the agent select the same eight survey approaches and reject unknown ones", () => {
  const sent: SurveyInput[] = [];
  const map = flightBindings(
    (i) => sent.push(i),
    () => {},
  );
  for (const [i, id] of [
    "leviathan",
    "windgate",
    "eastport",
    "beacon",
    "transect",
    "spillway",
    "convoy",
    "prism",
  ].entries()) {
    const key = `key:Digit${i + 1}` as const;
    map.press(key);
    map.release(key);
    map.press(`zone:${id}`);
    map.release(`zone:${id}`);
    const item = { type: "track", site: id };
    assert.equal(validate(surveyCommand, item), undefined);
    assert.deepEqual(sent.slice(-2), [item, item]);
  }
  assert.ok(validate(surveyCommand, { type: "track", site: "north" }));
});

test("Only the free-flight chart gives the pad four contracts per page", () => {
  const s = start(new Game().world.create(), [], stand);
  const seen: SurveyInput[] = [];
  const menu = { paused: false, touch: false, pad: false };
  const map = flightBindings(
    (input) => seen.push(input),
    () => {
      menu.paused = !menu.paused;
    },
    menu,
  );
  const tap = (i: number) => {
    map.press(`button:${i}`);
    map.release(`button:${i}`);
  };
  s.map = true;
  s.phase = "flight";
  bindChart(map, s);
  tap(2);
  assert.deepEqual(seen.pop(), { type: "recover" });
  s.phase = "roam";
  for (const page of [0, 1]) {
    s.journal.page = page;
    bindChart(map, s);
    for (const i of [0, 1, 2, 3, 4, 5, 8]) tap(i);
  }
  assert.deepEqual(seen, [
    ...["leviathan", "windgate", "eastport", "beacon"].map((site) => ({ type: "track", site })),
    { type: "jobs" },
    { type: "jobs" },
    { type: "map" },
    ...["transect", "spillway", "convoy", "prism"].map((site) => ({ type: "track", site })),
    { type: "jobs" },
    { type: "jobs" },
    { type: "map" },
  ]);
  assert.ok(menu.pad);
  tap(9);
  tap(0);
  assert.deepEqual(
    seen.at(-1),
    { type: "scan", down: false },
    "Pause must hide the contract bindings",
  );
  map.press("key:KeyM");
  assert.ok(!menu.pad);
});

test("Chart transitions and lost focus require a fresh pad press", () => {
  const s = start(new Game().world.create(), [], stand);
  s.phase = "roam";
  const seen: SurveyInput[] = [];
  const map = flightBindings(
    (input) => seen.push(input),
    () => {},
  );
  let tick = 0;
  function pad(button: number) {
    map.sample(++tick, [
      {
        index: 0,
        axes: [],
        buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: button === i })),
      },
    ]);
  }
  pad(0);
  s.map = true;
  bindChart(map, s);
  pad(0);
  assert.deepEqual(seen.splice(0), [
    { type: "scan", down: true },
    { type: "scan", down: false },
  ]);
  pad(5);
  s.journal.page = 1;
  bindChart(map, s);
  pad(5);
  map.cancel();
  pad(5);
  assert.deepEqual(seen.splice(0), [{ type: "jobs" }]);
  pad(1);
  s.map = false;
  bindChart(map, s);
  pad(1);
  assert.deepEqual(seen.splice(0), [{ type: "track", site: "spillway" }]);
  pad(-1);
  pad(1);
  map.cancel();
  pad(1);
  assert.deepEqual(seen, [
    { type: "axes", ...rest(), boost: true },
    { type: "axes", ...rest() },
  ]);
});
