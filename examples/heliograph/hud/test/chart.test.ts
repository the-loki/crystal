import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "@crystal/core";
import { stand } from "../../survey/route.ts";
import { start } from "../../survey/state.ts";
import { clip, heights, mapBox, project, unproject, windowOn } from "../chart.ts";
import { buttons, viewport } from "../layout.ts";

test("Meter coordinates round-trip from map touches at every magnification", () => {
  for (const [w, h] of [
    [2560, 1440],
    [1400, 960],
    [1680, 720],
    [440, 932],
    [820, 417],
    [600, 640],
    [384, 380],
  ]) {
    const v = viewport(w, h, false);
    const box = mapBox(v);
    assert.ok(box.x > 0 && box.y > 0 && box.y + box.width <= v.h && box.x + box.width <= v.w);
    const s = start(new Game().world.create(), [], stand);
    s.map = true;
    const keys = buttons(v, s, false);
    for (const key of ["zoomIn", "zoomOut", "map", "home"] as const)
      assert.ok(
        keys.some((k) => k.action === key),
        key,
      );
    for (const t of keys)
      assert.ok(
        t.y >= box.y + box.width ||
          t.y + t.height <= box.y ||
          t.x >= box.x + box.width ||
          t.x + t.width <= box.x,
      );
    for (const x of [-16000, -215, 15300])
      for (const z of [15800, -16000, 3200]) {
        for (let level = 0; level <= 4; level++) {
          const chart = windowOn(box, x, z, level);
          const b = project(chart, x, z);
          assert.ok(b.x >= box.x - 0.01 && b.x <= box.x + box.width + 0.01);
          const p = unproject(chart, b.x, b.y);
          assert.ok(p && Math.hypot(p.x - x, p.z - z) < 1e-6);
          assert.equal(unproject(chart, box.x - 0.1, box.y + 20), undefined);
          assert.ok(chart.startX >= -16000 && chart.startX + chart.range <= 16000);
        }
      }
  }
});
test("A route segment crossing both chart edges stays visible without drawing outside", () => {
  const b = { x: 20, y: 10, width: 200, height: 200 };
  assert.deepEqual(clip(b, { x: -50, y: 110 }, { x: 300, y: 110 }), [20, 110, 220, 110]);
  assert.deepEqual(clip(b, { x: 90, y: 50 }, { x: 90, y: 225 }), [90, 50, 90, 210]);
  assert.equal(clip(b, { x: 10, y: -30 }, { x: 10, y: 250 }), undefined);
});
test("The flight chart follows the height grid orientation and retains below-water relief", () => {
  const data = heights(4, (x, z) => x * 0.02 + z * 0.01);
  assert.equal(data.length, 16);
  assert.equal(data[0], -360);
  assert.equal(data[15], 360);
  assert.equal(data[8], -200);
});

test("All free-flight approaches can be chosen from the chart on a narrow phone or a cinema display", () => {
  for (const [w, h] of [
    [320, 540],
    [820, 394],
    [2560, 1440],
    [770, 741],
    [1400, 910],
    [3440, 1440],
    [1080, 1920],
  ]) {
    const v = viewport(w, h, true);
    const box = mapBox(v);
    const s = start(new Game().world.create(), [], stand);
    s.map = true;
    assert.ok(buttons(v, s, false).some((t) => t.action === "roam"));
    s.phase = "roam";
    for (const [page, ids] of [
      ["leviathan", "windgate", "eastport", "beacon"],
      ["transect", "spillway", "convoy", "prism"],
    ].entries()) {
      s.journal.page = page;
      const toggle = buttons(v, s, false).find((t) => t.action === "jobs");
      assert.ok(toggle && toggle.height >= 36 && toggle.y + toggle.height <= v.h);
      const cards = buttons(v, s, false).filter((t) => ids.includes(t.action));
      assert.deepEqual(
        cards.map((t) => t.action),
        ids,
      );
      for (const a of cards) {
        assert.ok(
          a.width > 120 &&
            a.height > 35 &&
            a.x >= 0 &&
            a.x + a.width <= v.w &&
            a.y + a.height <= v.h - 7,
        );
        assert.ok(a.y >= box.y + box.height + 5 || a.x >= box.x + box.width + 10);
        assert.ok(toggle.y + toggle.height <= a.y || a.y + a.height <= toggle.y);
      }
    }
  }
});
