import assert from "node:assert/strict";
import { test } from "node:test";
import { stickRadius, wardRank } from "../index.ts";
import { controls, enemyMeters, hit, indicator, notice, viewport } from "../layout.ts";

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

test("the locked target keeps a single readable meter when several helmets line up", () => {
  for (const [w, h] of [
    [2560, 1440],
    [844, 390],
    [390, 844],
  ]) {
    const v = viewport(w, h, w < 1000);
    const target = { x: w * 0.35, y: h * 0.38, health: 0.42, lock: true, boss: false };
    const far = { ...target, x: target.x + 2, lock: false, health: 1, range: 8 };
    const side = { ...far, x: w * 0.971 };
    const meters = enemyMeters(v, [far, target, side]);
    assert.equal(meters.length, 2);
    assert.equal(meters[0].lock, true);
    assert.equal(meters[0].health, 0.42);
    assert.ok(meters[1].x + meters[1].width / 2 <= v.w - 3);
    const close = { ...target, lock: false, range: 2 };
    assert.deepEqual(enemyMeters(v, [far, close]), enemyMeters(v, [close, far]));
    assert.equal(enemyMeters(v, [far, close])[0].health, 0.42);
    assert.equal(enemyMeters(v, [{ ...target, boss: true }]).length, 0);
  }
});

test("the objective, parry cue and boss label share the top edge without covering the action", () => {
  for (const [width, height] of [
    [2560, 1440],
    [1920, 500],
    [900, 1950],
    [844, 390],
    [390, 844],
    [400, 400],
    [2560, 1080],
  ]) {
    for (const touch of [true, false]) {
      const v = viewport(width, height, touch);
      for (const words of [
        "THE LAST TIMEKEEPER",
        "PERFECT GUARD",
        "INNER SHRINE  /  THE WARDEN WAITS",
      ]) {
        const cue = notice(v, words);
        assert.ok(cue.x - cue.width / 2 >= 8 && cue.x + cue.width / 2 <= v.w - 8);
        assert.ok(cue.y - cue.size * 0.5 > 4 && cue.y + cue.size * 0.5 < v.h * 0.177);
        if (v.portrait) assert.ok(cue.y + cue.size * 0.5 < 101);
        else if (v.compact) assert.ok(cue.y + cue.size * 0.5 < 44);
        else if (words === "PERFECT GUARD") assert.ok(cue.x < 380 && cue.y > 111);
        else assert.ok(cue.x - cue.width / 2 > 390);
      }
    }
  }
});

test("the restart control avoids the raised blade, chest, cloak and boots", () => {
  for (const [w, h] of [
    [390, 844],
    [390, 600],
    [400, 400],
    [844, 390],
    [640, 360],
    [1024, 768],
    [1440, 810],
    [2560, 1440],
    [3440, 1440],
  ]) {
    for (const touch of [true, false]) {
      const v = viewport(w, h, touch);
      const buttons = controls(v, { phase: "victory", hud: true, paused: false });
      const [r] = buttons;
      const x = r.x + r.width / 2;
      assert.ok(
        v.portrait ? r.y > v.h * 0.864 : r.x + r.width < v.w * 0.46,
        JSON.stringify({ w, h, touch, r }),
      );
      assert.ok(v.portrait ? x === v.w / 2 : x > v.w * 0.22 && x < v.w * 0.31);
      assert.equal(hit(buttons, x * v.scale, (r.y + r.height / 2) * v.scale, v.scale), "restart");
      assert.equal(hit(buttons, (v.portrait ? 0.5 : 0.72) * w, 0.64 * h, v.scale), undefined);
    }
  }
});

test("the danger arrow clears touch buttons and the resting stick throughout a turn", () => {
  for (const [w, h] of [
    [844, 390],
    [667, 375],
    [390, 844],
    [320, 620],
    [800, 800],
    [1024, 768],
    [768, 1024],
    [2560, 1440],
  ]) {
    const v = viewport(w, h, true);
    const buttons = controls(v, { phase: "play", paused: false, hud: true });
    for (let i = 0; i < 180; i++) {
      const { x, y, dx, dy, k } = indicator(v, (i * Math.PI) / 90);
      for (const [a, b] of [
        [x, y],
        [x + dx * 25 * k, y + dy * 25 * k],
        [x + dy * 22 * k, y - dx * 22 * k],
        [x - dy * 22 * k, y + dx * 22 * k],
      ]) {
        assert.ok(a > 4 && a < v.w - 4 && b > 4 && b < v.h - 4);
        assert.ok(Math.hypot(a - 93, b - v.h + 97) > 59);
        for (const pad of buttons) {
          if (!pad.round) continue;
          const dist = Math.hypot(a - pad.x - pad.width / 2, b - pad.y - pad.height / 2);
          assert.ok(dist > pad.width / 2 + 5, JSON.stringify({ w, h, i, a, b, pad }));
        }
      }
    }
  }
});
