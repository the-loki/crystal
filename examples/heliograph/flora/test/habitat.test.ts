import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { heightmap } from "@crystal/streaming/clipmap";
import { decodeRelief } from "../../terrain/codec.ts";
import { plateau, side } from "../../terrain/layout.ts";
import { type HeightAt, type Plant, plots } from "../habitat.ts";

const bytes = gunzipSync(readFileSync(new URL("../../assets/basin.bin.gz", import.meta.url)));
const { heightAt } = heightmap({ ...plateau, values: decodeRelief(bytes, side) });

function count(x: number, z: number, h: HeightAt = heightAt) {
  const rows: Plant[] = [];
  for (const layer of [0, 1] as const) {
    const size = layer === 0 ? 192 : 48;
    const cx = Math.floor(x / size),
      cz = Math.floor(z / size),
      n = layer === 0 ? 1 : 4;
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) rows.push(...plots(h, () => true, layer, cx + i, cz + j));
  }
  return rows;
}
test("salt, water, scree and dunes yield to riparian woodland and patchy upland scrub", () => {
  assert.equal(count(4500, 2800).length, 0);
  assert.equal(count(208, 4000, () => -1).length, 0);
  assert.equal(count(512, 1700, () => 0.3).length, 0);
  assert.equal(count(0, 1200, (x) => 810 + 2 * x).length, 0);
  const dune = count(12400, 13600),
    oasis = count(-1232, 4568),
    shelf = count(1170, 9584);
  assert.ok(oasis.filter((p) => p.kind === "palm").length > 40);
  assert.ok(oasis.filter((p) => p.kind === "reed").length > 130);
  assert.ok(oasis.length > dune.length * 9);
  assert.ok(!dune.some((p) => ["reed", "palm", "acacia"].includes(p.kind)));
  assert.ok(shelf.some((p) => p.kind === "juniper"));
  for (const species of ["grass", "agave", "brush"])
    assert.ok(shelf.some((p) => p.kind === species));
  assert.ok(oasis.every((p) => Math.abs(p.y - heightAt(p.x, p.z)) < 0.01 && p.y > 0));
});
test("plant identities and terrain placement are independent of travel direction and exclusions", () => {
  const all = count(-1256, 4612);
  const ids = new Set(all.map((p) => p.id));
  assert.equal(ids.size, all.length);
  const h = () => 450;
  const first = plots(h, () => true, 1, -4, 9);
  assert.ok(first.length > 3);
  const b = plots(h, (x, z, r) => x + r < -169 && z - r > 451, 1, -4, 9);
  assert.deepEqual(
    first.filter((p) => p.x + p.radius < -169 && p.z - p.radius > 451),
    b,
  );
  assert.deepEqual(
    plots(h, () => true, 1, -4, 9),
    first,
  );
  assert.deepEqual(
    plots(h, () => false, 1, -4, 9),
    [],
  );
  assert.equal(plots(h, () => true, 0, 84, 3).length, 0);
});

test("canyon terraces carry mesquite and reeds, with dry groves on the southern alluvial fan", () => {
  for (const [x, z] of [
    [-4776, 5040],
    [-7680, 6144],
    [-11690, 8110],
  ]) {
    const valley = count(x, z);
    const near = valley.filter((p) => p.y < 96 && p.kind === "acacia");
    assert.ok(near.length >= 20, String([x, z, near.length]));
    assert.ok(valley.some((p) => p.kind === "reed"));
  }
  assert.ok(count(4776, 8688).filter((p) => p.kind === "acacia").length >= 36);
});
