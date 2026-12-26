import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, type Tape } from "@crystal/engine";
import type { Control } from "@crystal/input";
import { bindings, type Menu } from "../bindings.ts";
import type { WardInput } from "../index.ts";

function pad(buttons: number[], ...axes: number[]) {
  return [
    {
      index: 0,
      axes,
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i) })),
    },
  ];
}

function player() {
  const inputs: WardInput[] = [];
  const menu: Menu = { paused: false, touch: false };
  const driver = bindings(
    (input) => inputs.push(input),
    menu,
    () => {
      driver.cancel();
      menu.paused = !menu.paused;
    },
  );
  const tap = (key: Control) => {
    assert.ok(driver.map.press(key));
    driver.map.release(key);
  };
  return { ...driver, menu, inputs, tap };
}

test("duplicate sources share held actions and release the last source only", () => {
  const { map, inputs } = player();
  map.press("key:KeyJ");
  map.press("zone:attack", "finger");
  map.press("mouse:2");
  map.press("key:KeyK");
  map.release("key:KeyJ");
  map.release("mouse:2");
  assert.deepEqual(inputs, [
    { type: "attack", down: true },
    { type: "parry", down: true },
  ]);
  map.release("finger");
  map.cancel();
  assert.deepEqual(inputs.slice(-2), [
    { type: "attack", down: false },
    { type: "parry", down: false },
  ]);
});

test("key and analog axes stay independent, positive left and forward", () => {
  const { map, inputs, stick } = player();
  map.press("key:KeyW");
  map.press("key:KeyA");
  assert.deepEqual(inputs.at(-1), { type: "move", left: 1, forward: 1 });
  map.press("key:KeyD");
  assert.deepEqual(inputs.at(-1), { type: "move", left: 0, forward: 1 });
  map.cancel();
  map.sample(1, pad([], -0.6, 0.1));
  const move = inputs.at(-1);
  assert.ok(move?.type === "move" && Math.abs(move.left - 0.5) < 0.00001 && move.forward === 0);
  stick(0.8, -0.5);
  assert.deepEqual(inputs.at(-1), { type: "move", left: 1, forward: -0.5 });
  map.disconnect(0);
  assert.deepEqual(inputs.at(-1), { type: "move", left: 0.8, forward: -0.5 });
  stick(0, 0);
  assert.deepEqual(inputs.at(-1), { type: "move", left: 0, forward: 0 });
});

test("a right stick turns at a fixed angular speed and stops on cancellation", () => {
  const { map, aim, cancel, inputs } = player();
  map.sample(1, pad([], 0, 0, 0.15, 0.06));
  aim(1 / 60);
  assert.equal(inputs.length, 0);
  map.sample(2, pad([], 0, 0, 1, -1));
  aim(1 / 60);
  aim(1 / 30);
  const [a, b] = inputs;
  assert.ok(a?.type === "look" && a.yaw < 0 && a.pitch > 0);
  assert.ok(b?.type === "look" && b.yaw === a.yaw * 2 && b.pitch === a.pitch * 2);
  cancel();
  map.sample(3, pad([], 0, 0, 1, -1));
  aim(1 / 60);
  assert.equal(inputs.length, 2);
});

test("pause clears movement and held actions, and requires neutral before the next gamepad press", () => {
  const { map, stick, tap, inputs, menu } = player();
  stick(0, 1);
  map.sample(1, pad([2]));
  tap("key:Escape");
  assert.equal(menu.paused, true);
  assert.deepEqual(inputs.filter((i) => i.type === "move").at(-1), {
    type: "move",
    left: 0,
    forward: 0,
  });
  assert.deepEqual(inputs.filter((i) => i.type === "attack").at(-1), {
    type: "attack",
    down: false,
  });
  inputs.length = 0;
  assert.equal(map.accepts("key:KeyJ"), false);
  assert.equal(map.accepts("key:Space"), false);
  tap("key:Enter");
  assert.equal(menu.paused, false);
  map.sample(2, pad([2]));
  assert.deepEqual(inputs, []);
  map.sample(3, pad([]));
  map.sample(4, pad([2]));
  assert.deepEqual(inputs, [{ type: "attack", down: true }]);
});

test("menu actions and keyboard shortcuts share one semantic command per press", () => {
  const { menu, tap, inputs } = player();
  for (const key of [
    "key:Enter",
    "key:ShiftRight",
    "key:Space",
    "mouse:1",
    "key:KeyQ",
    "key:KeyE",
    "key:KeyF",
    "key:KeyH",
    "key:KeyR",
    "zone:restart",
  ] as const)
    tap(key);
  for (const phase of ["title", "play", "down", "victory"] as const) {
    menu.phase = phase;
    tap("button:0");
  }
  assert.deepEqual(
    inputs.map((i) => i.type),
    [
      "start",
      "dodge",
      "jump",
      "lock",
      "lock",
      "burst",
      "heal",
      "hud",
      "retry",
      "restart",
      "start",
      "jump",
      "retry",
      "restart",
    ],
  );
});

test("the same fixed steps reproduce the player's semantic actions from a tape", async () => {
  async function run(tape?: Tape<WardInput>) {
    const game = new Game<WardInput>();
    const inputs: WardInput[] = [];
    game.use({
      name: "capture",
      systems: [
        {
          phase: "input",
          run(step) {
            inputs.push(...step.inputs);
          },
        },
      ],
    });
    try {
      if (tape) {
        await game.replay(tape);
        return { inputs, tape };
      }
      const finish = game.record();
      const { map, aim } = bindings(
        (i) => game.send(i),
        { paused: false, touch: false },
        () => {},
      );
      map.press("key:KeyW");
      map.sample(1, pad([2], 0, 0, 0.81, -0.5));
      aim(1 / 60);
      await game.step(3);
      map.cancel();
      await game.step();
      return { inputs, tape: finish() };
    } finally {
      await game.dispose();
    }
  }
  const a = await run();
  assert.equal(a.inputs.length, 5);
  assert.deepEqual((await run(a.tape)).inputs, a.inputs);
});

test("resuming with another gamepad control held requires a fresh press", () => {
  const { menu, tap, map, inputs } = player();
  tap("key:Escape");
  assert.ok(menu.paused);
  map.sample(1, pad([0, 2], -1, -1));
  assert.equal(menu.paused, false);
  map.sample(2, pad([2], -1, -1));
  map.sample(3, pad([]));
  assert.deepEqual(inputs, []);
  map.sample(4, pad([2], -1, 0));
  assert.deepEqual(inputs, [
    { type: "attack", down: true },
    { type: "move", left: 1, forward: 0 },
  ]);
});
