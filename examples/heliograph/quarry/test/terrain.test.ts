import assert from "node:assert/strict";
import { test } from "node:test";
import { quarryHeight, quarrySite } from "../index.ts";
import { benchPoint, haulPoint } from "../terrain.ts";

const [cx, cy, cz] = [-8620, 65, -5350];
function sample(x: number, z: number) {
  const u = x / 8,
    v = z / 8,
    i = Math.floor(u),
    j = Math.floor(v);
  const row = (n: number) =>
    quarryHeight(i * 8, n * 8) * (1 - u + i) + quarryHeight((i + 1) * 8, n * 8) * (u - i);
  return row(j) * (1 - v + j) + row(j + 1) * (v - j);
}

test("the excavation has a survey floor and meets the desert on a broad level apron", () => {
  assert.deepEqual(quarrySite, [cx, cy, cz]);
  for (let i = 0; i < 240; i++) {
    const a = (i * Math.PI) / 120;
    for (const radius of [0, 113, 307, 2770, 2800, 2930, 3200, 5400]) {
      const x = cx + radius * Math.cos(a),
        z = cz + radius * Math.sin(a);
      assert.equal(quarryHeight(x, z), radius < 500 ? cy : 365);
    }
  }
});

test("every intermediate bench has an all-weather corridor on the 8 metre terrain grid", () => {
  for (let bench = 1; bench < 12; bench++) {
    let usable = 0;
    for (let i = 0; i < 144; i++) {
      const [x, z] = benchPoint(bench, (i * Math.PI) / 72);
      const y = cy + 25 * bench;
      if (Math.abs(sample(x, z) - y) < 0.01 && Math.abs(sample(x + 24, z - 12) - y) < 0.01)
        usable++;
    }
    assert.ok(usable > 104, `narrow bench ${bench}: ${usable}`);
  }
});

test("the spiral road rises continuously from the core to the rim across the angle wrap", () => {
  let [px, pz] = haulPoint(0),
    py = sample(px, pz);
  assert.ok(Math.abs(py - cy) < 0.125);
  for (let i = 1; i <= 1800; i++) {
    const t = i / 1800,
      [x, z] = haulPoint(t),
      y = sample(x, z);
    const length = Math.hypot(x - px, z - pz);
    assert.ok(length > 1 && length < 18);
    assert.ok(Math.abs(y - py) / length < 0.12);
    assert.ok(Math.abs(y - (cy + t * 300)) < 0.23);
    assert.ok(Math.abs(quarryHeight(x + 16, z + 5) - y) < 2.8);
    px = x;
    pz = z;
    py = y;
  }
  assert.ok(Math.abs(py - 365) < 0.08);
});

test("the crawler pads and cutting wheels on three separate benches meet level soil", async () => {
  const { diggers } = await import("../excavator.ts");
  const elevations = new Set<number>();
  for (const [x, z, yaw, k] of diggers) {
    const y = sample(cx + x, cz + z);
    elevations.add(Math.round(y));
    for (const along of [-59, -44, 0, 44, 59, 252])
      for (const width of [-37, 37]) {
        const px = cx + x + k * (along * Math.cos(yaw) + width * Math.sin(yaw));
        const pz = cz + z + k * (width * Math.cos(yaw) - along * Math.sin(yaw));
        assert.ok(Math.abs(sample(px, pz) - y) < 0.27);
      }
  }
  assert.equal(elevations.size, 3);
});
