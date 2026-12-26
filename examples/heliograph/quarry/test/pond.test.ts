import assert from "node:assert/strict";
import { test } from "node:test";
import { pits, ponds, shore } from "../pond.ts";
import { quarryHeight, quarrySite } from "../terrain.ts";

const [cx, , cz] = quarrySite;

test("the lined tailings basins and settling tanks sit entirely within the level northern rim", () => {
  for (const [x, z, w, d] of [...ponds, ...pits]) {
    for (let i = 0; i <= 16; i++)
      for (const e of [-1, 1]) {
        const [a, b] = shore(x + w * (i / 16 - 0.5), z + (e * d) / 2);
        assert.ok(Math.hypot(a, b) < 2800);
        assert.equal(quarryHeight(a + cx, b + cz), 365);
      }
  }
});

test("the two evaporation ponds use independent lined basins with hydraulic separation", () => {
  assert.ok(ponds.length >= 2);
  for (const [i, [x, z, w, d]] of ponds.entries()) {
    assert.ok(w * d > 90_000);
    for (const [u, v, p, q] of ponds.slice(0, i))
      assert.ok(Math.abs(x - u) > (w + p) / 2 + 2 || Math.abs(z - v) > (d + q) / 2 + 2);
  }
});

test("the screened ore stockpiles touch the floor and the outer terraces without intruding on the central scan", async () => {
  const { heaps, heap } = await import("../stock.ts");
  const data = heap();
  assert.ok(heaps.length >= 12);
  for (const [x, z, w, h, d, yaw] of heaps) {
    let contact = false;
    const y = quarryHeight(x + cx, z + cz);
    const v = data.vertices;
    for (let i = 0; i < v.length; i += 12) {
      const px = x + w * v[i] * Math.cos(yaw) + d * v[i + 2] * Math.sin(yaw);
      const pz = z + d * v[i + 2] * Math.cos(yaw) - w * v[i] * Math.sin(yaw);
      const py = y + v[i + 1] * h;
      const radial = px * px + pz * pz;
      assert.ok(radial > 84 ** 2 && radial < 2800 ** 2);
      if (py < quarryHeight(cx + px, cz + pz)) contact = true;
    }
    assert.ok(contact);
  }
});

test("independent stockyard booms reach the tops of asymmetrical crushed ore banks", async () => {
  const { heaps, heap } = await import("../stock.ts");
  const { stackers } = await import("../stacker.ts");
  const { vertices: v } = heap();
  const peaks = new Set<number>();
  for (let i = 0; i < v.length; i += 12)
    if (v[i + 1] > 0.89) peaks.add(Math.round((v[i] + 0.5) * 10));
  assert.ok(peaks.size >= 3);
  for (const [x, z, index] of stackers) {
    const [a, b] = heaps[index];
    const length = Math.hypot(x - a, z - b);
    assert.ok(length > 140 && length < 312);
    const ground = quarryHeight(x + cx, z + cz);
    for (let i = 0; i < 32; i++)
      assert.equal(quarryHeight(cx + x + 39 * Math.cos(i), cz + z + 39 * Math.sin(i)), ground);
  }
});

test("the substation and three-phase line stay on land outside the evaporation ponds", async () => {
  const { pylons, pump } = await import("../pump.ts");
  for (const [x, z] of [...pylons, pump]) {
    const [a, b] = shore(x, z);
    assert.ok(Math.hypot(a, b) < 2770);
    assert.equal(quarryHeight(a + cx, b + cz), 365);
    for (const [u, v, w, h] of ponds)
      assert.ok(Math.abs(x - u) > w / 2 + 13 || Math.abs(z - v) > h / 2 + 13);
  }
});
