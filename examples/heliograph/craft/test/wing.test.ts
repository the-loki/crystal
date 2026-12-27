import assert from "node:assert/strict";
import { test } from "node:test";
import { Kit } from "../kit.ts";
import { tip, wing, wingPoint } from "../wing.ts";

test("The underwing treatment stays in aircraft metres on either side of the movable joint", () => {
  for (const [bone, build] of [
    ["side", wing],
    ["tip", tip],
  ] as const) {
    const kit = new Kit(bone);
    build(kit);
    const underside = [...kit.build()].find(({ kind }) => kind === "lowerWing");
    assert.ok(underside);
    assert.equal(underside.bone, bone);
    const v = underside.data.vertices;
    let pin = 0;
    for (let i = 0; i < v.length; i += 12) {
      assert.equal(v[i], v[i + 6]);
      assert.equal(v[i + 2], v[i + 7]);
      if (Math.abs(v[i] - 4.84) < 1e-4) pin++;
    }
    assert.ok(pin > 12);
  }
});

test("Flap drive fairings break the trailing edge without long or isolated spikes", () => {
  const kit = new Kit("side");
  wing(kit);
  const fairings = [...kit.build()].find(({ kind }) => kind === "alloy");
  assert.ok(fairings);
  const v = fairings.data.vertices;
  for (const u of [0.471, 0.536]) {
    const [x, y, z] = wingPoint(u, 1, true);
    const offsets = [];
    for (let i = 0; i < v.length; i += 12) {
      if (Math.abs(v[i] - x) < 0.08 && Math.abs(v[i + 1] - y) < 0.2) offsets.push(z - v[i + 2]);
    }
    assert.ok(Math.max(...offsets) > 0.084 && Math.max(...offsets) < 0.19);
    assert.ok(Math.min(...offsets) < -0.31);
  }
});
