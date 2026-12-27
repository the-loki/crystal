import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { stand } from "../../survey/route.ts";
import { start } from "../../survey/state.ts";
import { buttons, hit, viewport } from "../layout.ts";

const sizes = [
  [2560, 1440],
  [3840, 2160],
  [1440, 900],
  [1180, 640],
  [820, 1180],
  [1080, 1920],
  [2560, 1080],
  [1440, 1440],
  [1000, 900],
  [360, 740],
  [320, 568],
  [640, 320],
  [854, 393],
];
const create = () => start(new Game().world.create(), [], stand);
test("No input regions overlap on a phone, a tablet or a wide display", () => {
  const s = create();
  let checked = 0;
  for (const [w, h] of sizes)
    for (const touch of [false, true])
      for (const paused of [false, true])
        for (const map of [false, true])
          for (const phase of ["dock", "flight", "link", "totality", "report", "roam"] as const) {
            s.phase = phase;
            s.map = map;
            const v = viewport(w, h, touch);
            const targets = buttons(v, s, paused);
            for (let i = 0; i < targets.length; i++) {
              const a = targets[i];
              assert.ok(
                a.width >= 36 &&
                  a.height >= 34 &&
                  a.x >= 0 &&
                  a.y >= 0 &&
                  a.x + a.width <= v.w &&
                  a.y + a.height <= v.h,
                JSON.stringify({ w, h, touch, a }),
              );
              assert.equal(
                hit(
                  targets,
                  (a.x + a.width / 2) * v.scale,
                  (a.y + a.height / 2) * v.scale,
                  v.scale,
                ),
                a.action,
              );
              for (const b of targets.slice(i + 1)) {
                assert.ok(
                  a.x >= b.x + b.width ||
                    b.x >= a.x + a.width ||
                    a.y >= b.y + b.height ||
                    b.y >= a.y + a.height,
                  JSON.stringify({ w, h, phase, touch, a, b }),
                );
              }
              checked++;
            }
          }
  assert.ok(checked > 2000);
});
test("Compass, survey and drone controls stay accessible from touch alone", () => {
  const v = viewport(932, 430, true);
  const s = create();
  const available = () => buttons(v, s, false).map((t) => t.action);
  for (const action of ["launch", "roam", "map", "sun", "weather", "scope"] as const)
    assert.ok(available().includes(action));
  for (const action of ["sun", "weather"]) {
    assert.ok(buttons(v, s, true).some((t) => t.action === action));
  }
  s.phase = "flight";
  for (const action of [
    "pause",
    "left",
    "right",
    "scope",
    "thrust",
    "brake",
    "boost",
    "up",
    "down",
    "map",
    "guide",
    "scan",
    "recover",
  ] as const)
    assert.ok(available().includes(action), action);
  s.hud = false;
  assert.deepEqual(available(), ["pause"]);
  s.hud = true;
  s.map = true;
  assert.ok(available().includes("map"));
  s.map = false;
  s.phase = "report";
  assert.ok(available().includes("restart") && available().includes("roam"));
});

test("The flight scope keeps its controls separated on portrait and landscape screens", () => {
  const s = create();
  s.scope = true;
  for (const [w, h] of sizes)
    for (const touch of [true, false]) {
      const v = viewport(w, h, touch);
      const row = buttons(v, s, false);
      for (const action of [
        "scope",
        "next",
        "previous",
        "divide",
        "resolution",
        "fog",
        "bloom",
        "ao",
        "exposure",
      ])
        assert.ok(
          row.some((t) => t.action === action),
          action,
        );
      for (const a of row) {
        assert.ok(
          a.x >= 0 &&
            a.y >= 0 &&
            a.x + a.width <= v.w &&
            a.y + a.height <= v.h &&
            a.width >= 36 &&
            a.height >= 34,
        );
        for (const b of row) {
          if (a === b) continue;
          assert.ok(
            a.x >= b.x + b.width ||
              b.x >= a.x + a.width ||
              a.y >= b.y + b.height ||
              b.y >= a.y + a.height,
            JSON.stringify({ w, h, a, b }),
          );
        }
      }
    }
});
test("Cinematic cameras remain operable on small displays without covering adjacent controls", () => {
  const s = create();
  for (const [width, height] of sizes)
    for (const touch of [false, true]) {
      const v = viewport(width, height, touch);
      s.tour = undefined;
      assert.ok(buttons(v, s, false).some((b) => b.action === "tour"));
      s.tour = { id: "harbour", frame: 150, playing: true, lighting: true };
      const panel = buttons(v, s, false);
      for (const action of ["scope", "sun", "weather", "tour", "lastView", "scan", "nextView"])
        assert.ok(
          panel.some((b) => b.action === action),
          action,
        );
      for (const [i, a] of panel.entries()) {
        assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= v.w && a.y + a.height <= v.h);
        for (const b of panel.slice(i + 1))
          assert.ok(
            a.x + a.width <= b.x ||
              b.x + b.width <= a.x ||
              a.y + a.height <= b.y ||
              b.y + b.height <= a.y,
            JSON.stringify([width, height, a, b]),
          );
      }
    }
});

test("Flight header hit boxes share the centre of each painted icon", () => {
  const s = create();
  s.phase = "flight";
  for (const [width, height] of sizes)
    for (const touch of [false, true]) {
      const v = viewport(width, height, touch);
      const controls = buttons(v, s, false).filter((t) =>
        ["pause", "map", "scope"].includes(t.action),
      );
      assert.equal(controls.length, 3);
      for (const t of controls) assert.equal(t.y + t.height / 2, v.compact || v.portrait ? 39 : 48);
    }
});
