import assert from "node:assert/strict";
import { test } from "node:test";
import { stickRadius, wardRank } from "../index.ts";
import { controls, hit, viewport } from "../layout.ts";

test("a thumb can reach each combat action without crossing into another control", () => {
  for (const [width, height] of [
    [2560, 1440],
    [1464, 696],
    [844, 390],
    [667, 375],
    [390, 844],
    [320, 620],
    [800, 800],
    [1136, 640],
  ]) {
    const v = viewport(width, height, true);
    const buttons = controls(v, { phase: "play", paused: false, hud: true });
    const tap = (x: number, y: number) => hit(buttons, x, y, v.scale);
    assert.ok(stickRadius(width, height) > 30);
    assert.deepEqual(buttons.map((b) => b.action).sort(), [
      "attack",
      "burst",
      "dodge",
      "heal",
      "jump",
      "lock",
      "move",
      "parry",
      "pause",
    ]);
    for (const b of buttons) {
      assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.w && b.y + b.height <= v.h);
      const x = (b.x + b.width / 2) * v.scale,
        y = (b.y + b.height / 2) * v.scale;
      assert.equal(tap(x, y), b.action);
      assert.equal(tap(x + 10, y - 5), b.action);
    }
    assert.equal(tap(width * 0.25, height * 0.82), "move");
    assert.equal(tap(width * 0.52, height * 0.44), undefined);
    assert.equal(tap(-1, height * 0.81), undefined);
  }
});

test("a hidden desktop HUD has no hot spots and each overlay routes to the correct action", () => {
  const v = viewport(2560, 1440, false);
  for (const [phase, action] of [
    ["title", "start"],
    ["down", "retry"],
    ["victory", "restart"],
  ] as const) {
    const buttons = controls(v, { phase, paused: false, hud: true });
    assert.equal(buttons[0]?.action, action);
  }
  assert.equal(controls(v, { phase: "play", paused: false, hud: false }).length, 0);
  const pause = controls(v, { phase: "play", paused: true, hud: false });
  assert.deepEqual(
    pause.map((b) => b.action),
    ["pause", "retry", "restart", "hud"],
  );
  assert.ok(
    controls(viewport(390, 844, true), { phase: "play", paused: false, hud: false }).some(
      (b) => b.action === "pause",
    ),
  );
});

test("the end seal rewards a fast unbroken chain and reserves S for a flawless run", () => {
  assert.equal(wardRank(85, 0, 20), "S");
  assert.equal(wardRank(85, 0, 4), "A");
  assert.equal(wardRank(60, 1, 20), "A");
  assert.equal(wardRank(130, 0, 4), "B");
  assert.equal(wardRank(160, 4, 20), "C");
});

test("pause controls and the compact title stay inside the canvas in every orientation", () => {
  for (const [w, h] of [
    [320, 568],
    [640, 360],
    [778, 380],
    [1440, 810],
    [1920, 500],
    [400, 400],
    [1024, 768],
  ]) {
    const v = viewport(w, h, true);
    for (const phase of ["title", "down", "victory", "play"] as const) {
      const buttons = controls(v, { phase, hud: true, paused: phase === "play" });
      for (const b of buttons) {
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= v.w && b.y + b.height <= v.h);
        assert.equal(
          hit(buttons, (b.x + b.width * 0.52) * v.scale, (b.y + b.height * 0.5) * v.scale, v.scale),
          b.action,
        );
      }
    }
  }
});

test("a healing tap wins over the stick, whose deltas use physical pixels at every density", () => {
  const v = viewport(1170, 2532, true);
  const buttons = controls(v, { phase: "play", hud: true, paused: false });
  assert.equal(hit(buttons, 159, 1953, v.scale), "heal");
  assert.equal(hit(buttons, 330, 1953, v.scale), "move");
  assert.equal(stickRadius(1170, 2532), 162);
  assert.throws(() => stickRadius(390, 0), RangeError);
});
