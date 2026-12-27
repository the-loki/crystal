import assert from "node:assert/strict";
import test from "node:test";
import { UI } from "@crystal/2d/ui";
import { Game } from "@crystal/engine";
import { layout } from "../layout.ts";
import { type Input, pilgrimage } from "../play.ts";

test("A phone can focus all three sites and hold the lantern without overlapping controls", async () => {
  const game = new Game<Input>();
  const trip = pilgrimage(game.world);
  game.use(trip);
  const ui = new UI();
  const verify = (w: number, h: number, ids: string[]) => {
    layout(ui, trip.status(), w, h);
    for (const id of ids) {
      const box = ui.bounds(id);
      assert.ok(
        box && box.x >= 0 && box.y >= 0 && box.x + box.width <= w && box.y + box.height <= h,
      );
      assert.equal(ui.hit(box.x + box.width / 2, box.y + box.height / 2), id);
    }
  };
  for (const [w, h] of [
    [320, 644],
    [844, 390],
    [1440, 900],
  ])
    verify(w, h, ["site0", "site1", "site2", "light", "photo", "home"]);
  game.send({ type: "focus", site: 1 });
  await game.step();
  verify(320, 644, ["back", "hold", "light"]);
});
