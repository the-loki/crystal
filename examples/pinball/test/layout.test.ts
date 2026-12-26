import { strict as assert } from "node:assert";
import { test } from "node:test";
import { arrange } from "../layout.ts";

test("Each portrait screen has unobstructed touch buttons below the entire table", () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [820, 890],
  ]) {
    const { buttons, extent, phone } = arrange(w, h);
    assert.equal(phone, true);
    for (const rect of buttons) {
      assert.ok(
        rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.width <= w + 0.01 &&
          rect.y + rect.height <= h + 0.01,
      );
      assert.ok(rect.height >= 44);
      if (rect.key !== "restart") assert.ok(rect.y > h * (0.5 + 9.8 / extent));
    }
  }
});
