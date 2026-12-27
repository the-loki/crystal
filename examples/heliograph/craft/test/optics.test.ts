import assert from "node:assert/strict";
import { test } from "node:test";
import { Kit } from "../kit.ts";
import { observatory } from "../optics.ts";

test("The forward canopy carries its metal trim in a single symmetric gasket", () => {
  const kit = new Kit("body");
  observatory(kit);
  const side = [new Set<string>(), new Set<string>()];
  const finishes = new Set<number>();
  for (const { kind, data } of kit.build()) {
    if (kind !== "alloy" && kind !== "graphite") continue;
    const v = data.vertices;
    for (let i = 0; i < v.length; i += 12) {
      const [x, y, z] = v.subarray(i, i + 3);
      if (Math.abs(x) < 0.76 || z < 4.17 || z > 4.24) continue;
      finishes.add(v[i + 8]);
      const key = [Math.abs(x), y, z, v[i + 8]].join();
      side[Number(x > 0)].add(key);
    }
  }
  assert.ok(side[0].size > 4);
  assert.equal(finishes.size, 2);
  assert.deepEqual(side[0], side[1]);
});
