import assert from "node:assert/strict";
import { test } from "node:test";
import { UI } from "@crystal/2d/ui";
import { layout } from "../hud.ts";
import { reefs } from "../play.ts";
import { viewport } from "../view.ts";

test("The dive controls expose distinct, keyboard-accessible targets outside the playfield", () => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [800, 360],
    [320, 640],
    [640, 320],
    [810, 860],
  ]) {
    const view = viewport(width, height);
    const ui = new UI();
    layout(ui, view, "swimming");
    for (const id of ["pause", "restart", "dash"]) {
      const rect = ui.bounds(id);
      assert.ok(rect && rect.width >= 40 && rect.height >= 40);
      const x = rect.x + rect.width / 2,
        y = rect.y + rect.height / 2;
      assert.equal(ui.hit(x, y), id);
      ui.key("Tab");
      assert.equal(ui.key("Enter"), id);
    }
    for (const [x, y] of reefs.flatMap((reef) => reef.shells)) {
      const p = view.project({ x, y });
      assert.equal(ui.hit(p.x, p.y), undefined);
    }
    for (const mode of ["paused", "won", "lost"] as const) {
      layout(ui, view, mode);
      assert.equal(ui.bounds("dash"), undefined);
      ui.focus();
      ui.key("Tab");
      assert.equal(ui.key("Enter"), mode === "paused" ? "pause" : "restart");
    }
  }
});
