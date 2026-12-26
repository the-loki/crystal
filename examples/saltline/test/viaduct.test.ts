import assert from "node:assert/strict";
import { test } from "node:test";
import { bridge, trackPosition } from "../road.ts";
import { leg, pylons, sculpt, stayLayout } from "../viaduct.ts";

test("cable stay pairs meet the banked bridge deck without crossing the drivable section", () => {
  const stays = stayLayout();
  assert.ok(stays.length > 100);
  for (const { mast, side, d, anchor, eye, h } of stays) {
    assert.ok(d >= bridge[0] && d <= bridge[1]);
    assert.deepEqual(anchor, trackPosition(d, side * 10.18, 0.17));
    assert.ok(h >= 19 && h < 72);
    const { lane, radius } = leg(h);
    assert.ok(lane > radius - 0.14);
    assert.deepEqual(eye, trackPosition(mast, side * lane, h));
    for (let i = 0; i <= 25; i++) {
      const s = i / 25;
      const along = mast * s + d * (1 - s);
      const height = s * h + (1 - s) * 0.17;
      if (height < 8) assert.ok((1 - s) * 10.18 + s * lane > 8.45, along.toString());
    }
  }
  for (const [i, m] of pylons.entries()) {
    const pairs = stays.filter((x) => x.mast === m && x.side === 1);
    for (const stay of pairs)
      assert.ok(stays.some((y) => y.mast === m && y.side === -1 && y.d === stay.d));
    const first = Math.min(...pairs.map((x) => x.d)),
      last = Math.max(...pairs.map((x) => x.d));
    assert.ok(i === 0 ? first < 478 && last > 640 : first < 652 && last > 814);
  }
});

test("the bridge pylons leave clearance for all five cars and meet the foundations", () => {
  for (let h = -2; h < 10; h += 0.125) {
    const { lane, radius } = leg(h);
    assert.ok(lane - radius > 8.59);
  }
  for (const d of pylons)
    for (const side of [-1, 1]) {
      const mesh = sculpt(d, side);
      const y: number[] = [];
      for (let j = 0; j < mesh.vertices.length; j += 12) {
        const [, v, , a, b, c] = mesh.vertices.subarray(j, j + 6);
        y.push(v);
        assert.ok(Math.abs(Math.hypot(a, b, c) - 1) < 0.01);
      }
      assert.ok(Math.min(...y) < 4);
      assert.ok(Math.max(...y) > 91);
      assert.ok(mesh.indices.length > 2000);
    }
});
