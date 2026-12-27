import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { camera } from "@crystal/geometry";
import { initial } from "../../flight/state.ts";
import { stand } from "../../survey/route.ts";
import { reading, start } from "../../survey/state.ts";
import { holdingPad, readings, readoutSlot, scanProgress } from "../cockpit.ts";
import { buttons, hit, viewport } from "../layout.ts";
import { locator } from "../navigation.ts";

const devices = [
  [2560, 1440],
  [3440, 1440],
  [1280, 720],
  [1180, 720],
  [1440, 1440],
  [850, 768],
  [1024, 768],
  [674, 568],
  [640, 320],
  [930, 430],
  [850, 399],
  [430, 932],
  [390, 844],
  [360, 740],
  [320, 568],
];

function scene(phase: "flight" | "roam") {
  const s = start(new Game().world.create(), [], stand);
  s.camera = 2;
  s.phase = phase;
  return s;
}
test("Onboard controls keep the central display clear and retain every touch action", () => {
  for (const phase of ["flight", "roam"] as const)
    for (const [w, h] of devices) {
      const s = scene(phase),
        v = viewport(w, h, true);
      const box = buttons(v, s, false);
      const expected = buttons(v, { ...s, camera: 1 }, false).map((t) => t.action);
      assert.deepEqual(box.map((t) => t.action).sort(), expected.sort());
      const panel = v.h * (v.portrait ? 0.179 : 0.246);
      for (const [i, t] of box.entries()) {
        const caption = JSON.stringify({ phase, w, h, t });
        assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.width <= v.w && t.y + t.height <= v.h, caption);
        assert.ok(t.width >= 40 && t.height >= 42, caption);
        assert.ok(
          t.y + t.height < v.h * 0.65 ||
            t.y > v.h * 0.83 ||
            Math.abs(t.x + t.width / 2 - v.w / 2) - t.width / 2 > panel,
          caption,
        );
        assert.equal(
          hit(box, (t.x + t.width / 2) * v.scale, (t.y + t.height / 2) * v.scale, v.scale),
          t.action,
        );
        for (const u of box.slice(i + 1))
          assert.ok(
            t.x + t.width <= u.x ||
              u.x + u.width <= t.x ||
              t.y + t.height <= u.y ||
              u.y + u.height <= t.y,
            caption,
          );
      }
    }
});

test("Keyboard scan prompt is hit-testable above the horizon and never moves in chase view", () => {
  for (const [w, h] of devices) {
    const s = scene("flight"),
      v = viewport(w, h, false);
    s.locked = true;
    const box = buttons(v, s, false);
    const scan = box.find((t) => t.action === "scan");
    assert.ok(scan);
    assert.ok(scan.y >= (v.portrait ? 127 : 70) && scan.y + scan.height < v.h * 0.38);
    assert.equal(hit(box, w / 2, (scan.y + scan.height / 2) * v.scale, v.scale), "scan");
    const other = buttons(v, { ...s, camera: 1 }, false).find((t) => t.action === "scan");
    assert.equal(other?.y, v.h - 127);
  }
});

test("A rearward turn cue stops before the coaming and preserves the real screen projection in front", () => {
  for (const [w, h] of devices)
    for (const touch of [false, true]) {
      const v = viewport(w, h, touch);
      const { viewProjection: m } = camera({
        position: [0, 0, 0],
        target: [0, 0, -1],
        aspect: w / h,
      });
      const cue = locator(v, m, [0, -2, 0], true);
      assert.ok(!cue.visible && cue.y <= 0.675 * v.h && cue.y > 0.5 * v.h);
      assert.deepEqual(locator(v, m, [0, 0, -3], true), locator(v, m, [0, 0, -3]));
    }
});

test("Auxiliary flight readings stay above mobile actions or alongside the hardware, never across it", () => {
  for (const [w, h] of devices)
    for (const touch of [false, true]) {
      const v = viewport(w, h, touch);
      const slot = readoutSlot(v);
      assert.ok(
        slot.x >= 0 && slot.x + slot.width <= v.w && slot.y >= 0 && slot.y + slot.height <= v.h,
      );
      if (v.portrait) assert.ok(slot.y + slot.height <= v.h * 0.27);
      else if (!touch) assert.ok(slot.x >= v.w * 0.5 + v.h * 0.29);
      else assert.ok(slot.y + slot.height <= v.h - 139);
      const s = scene("flight");
      for (const b of buttons(v, s, false)) {
        assert.ok(
          b.x >= slot.x + slot.width ||
            b.x + b.width <= slot.x ||
            b.y >= slot.y + slot.height ||
            b.y + b.height <= slot.y,
        );
      }
    }
});

test("Wide and tablet touch banks leave the two side dials legible at the narrowest cockpit field of view", () => {
  for (const [w, h] of devices) {
    const v = viewport(w, h, true);
    if (v.portrait) continue;
    const radius = v.h * (0.465 - 0.12 * Math.max(0, 1.68 - w / h));
    for (const b of buttons(v, scene("flight"), false)) {
      if (b.y + b.height <= v.h * 0.708) continue;
      assert.ok(
        Math.abs(b.x + b.width / 2 - v.w / 2) - b.width / 2 >= radius,
        JSON.stringify({ w, h, b, radius }),
      );
    }
  }
});
test("Turn cues clear the two small side readouts and the compass, including steep approach angles", () => {
  for (const [w, h] of devices) {
    const v = viewport(w, h, true);
    const { viewProjection: m } = camera({
      position: [0, 0, 0],
      target: [0, 0, -1],
      aspect: w / h,
    });
    const slot = readoutSlot(v);
    for (let k = -20; k <= 20; k++) {
      const { x, y } = locator(v, m, [1, k * 0.04, 1], true);
      assert.ok(y >= (v.portrait ? 171 : 108) - 0.0001);
      assert.ok(
        x + 19 <= slot.x + 0.001 || y + 19 <= slot.y || y - 43 >= slot.y + slot.height,
        JSON.stringify({ w, h, x, y, slot }),
      );
    }
  }
});

test("Touch pilots can read a held scan above the thumb and recover airspeed on release", () => {
  const s = scene("flight");
  const f = initial(0, 107, false);
  f.speed = 83;
  const view = viewport(430, 932, true);
  const codes: string[] = [];
  const p = {
    code(value: string) {
      codes.push(value);
      return 1;
    },
    rect() {},
  };
  const link = reading(0);
  const draw = () => {
    codes.length = 0;
    readings(p, view, { vehicle: f, session: s, links: [link], position: [0, 122, 0] });
  };
  s.locked = true;
  s.scanning = true;
  link.signal = 0.414;
  draw();
  assert.ok(codes.includes("SCAN 41%"));
  s.phase = "roam";
  s.journal.progress = 0.85;
  draw();
  assert.ok(codes.includes("SCAN 85%"));
  s.scanning = false;
  draw();
  assert.ok(codes.includes("299 KM/H"));
  const desktop = viewport(2560, 1440, false);
  const read = () => {
    codes.length = 0;
    readings(p, desktop, { vehicle: f, session: s, links: [link], position: [0, 122, 0] });
  };
  read();
  assert.deepEqual(codes, ["ALT", "V/S", "122 M", "0 M/S"]);
  s.look.yaw = 0.6;
  read();
  assert.deepEqual(codes, ["KM/H", "AGL", "299", "107 M"]);
});

test("A confirmed deck landing replaces the turn cue with the hold instruction only while onboard", () => {
  const s = scene("roam");
  s.journal.selected = 2;
  s.journal.stage = "hold";
  assert.equal(holdingPad(s), false);
  s.journal.progress = 0.01;
  assert.equal(holdingPad(s), true);
  s.camera = 1;
  assert.equal(holdingPad(s), false);
  s.camera = 2;
  s.journal.selected = 1;
  assert.equal(holdingPad(s), false);
});

test("A new exposure at the falls starts an empty shutter even with two readings in the journal", () => {
  const session = scene("roam");
  Object.assign(session.journal, { selected: 7, progress: 2 / 3, exposures: 2, entry: 0 });
  const state = { session, links: [reading(0)] };
  assert.equal(scanProgress(state), 0);
  session.journal.entry = 30;
  assert.equal(scanProgress(state), 2 / 3);
});
