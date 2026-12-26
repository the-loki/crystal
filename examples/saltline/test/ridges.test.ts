import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { ridgeAtlas } from "../content.ts";
import { headland, islets, makeIsland, reliefTiles } from "../islands.ts";

test("each high island has a different erosion pattern and a submerged skirt", () => {
  const packed = readFileSync(new URL("../assets/ridges.bin.gz", import.meta.url));
  assert.equal(packed.length, ridgeAtlas.bytes);
  assert.equal(createHash("sha256").update(packed).digest("base64"), ridgeAtlas.sha256);
  const field = gunzipSync(packed, { maxOutputLength: ridgeAtlas.unpacked });
  assert.throws(() => reliefTiles(field.subarray(1)), RangeError);
  const ridges = reliefTiles(field);
  assert.ok(!ridges.has(headland));
  const unique = new Set<string>();
  for (const land of islets) {
    if (land.height <= 130) continue;
    const data = ridges.get(land);
    assert.ok(data);
    unique.add(createHash("sha256").update(data).digest("hex"));
    const { vertices } = makeIsland(land, data);
    const side = Math.sqrt(vertices.length / 12);
    let peak = 0,
      open = 0,
      deep = 0;
    for (let i = 0; i < vertices.length; i += 12) {
      const y = vertices[i + 1],
        n = i / 12;
      if (n % side === 0 || n % side === side - 1 || n < side || n >= side * (side - 1))
        assert.ok(y < 0);
      peak = Math.max(peak, y);
      if (y > land.height * 0.3) {
        if (vertices[i + 11] > 0.91) open++;
        if (vertices[i + 11] < 0.72) deep++;
      }
    }
    assert.ok(peak > land.height * 0.8 && peak <= land.height, String(peak));
    assert.ok(
      open > 100 && deep > 60,
      `${land.seed}: ${open} open slopes and ${deep} sheltered gullies`,
    );
  }
  assert.equal(unique.size, 16);
});

test("baked sky visibility distinguishes each peak from steep shadowed gullies", () => {
  const field = gunzipSync(readFileSync(new URL("../assets/ridges.bin.gz", import.meta.url)));
  for (const [land, tile] of reliefTiles(field)) {
    const { vertices: v } = makeIsland(land, tile);
    let peak = 0,
      deep = 0;
    for (let i = 0; i < v.length; i += 12) {
      if (v[i + 1] > v[peak + 1]) peak = i;
      if (v[i + 1] > 5 && v[i + 10] < 0.73) deep++;
      assert.ok(v[i + 10] >= 0 && v[i + 10] <= 1);
    }
    assert.equal(v[peak + 10], 1);
    assert.ok(deep > 100, `Only ${deep} sheltered samples on ridge ${land.seed}`);
  }
});

test("the erosion atlas stays pinned at wet margins and summits while shaping gentler foothills", () => {
  const field = gunzipSync(readFileSync(new URL("../assets/ridges.bin.gz", import.meta.url)));
  for (const [land, tile] of reliefTiles(field)) {
    const { vertices: v } = makeIsland(land, tile);
    let inset = 0,
      count = 0;
    for (let j = 0; j < tile.length; j++) {
      const raw = (tile[j] / 255) * (land.height + 3.5) - 3.5;
      const final = v[j * 12 + 1];
      if (raw < 0 || raw > land.height * 0.99) assert.ok(Math.abs(final - raw) < 0.03);
      if (raw > land.height * 0.18 && raw < land.height * 0.47) {
        inset += raw - final;
        count++;
      }
    }
    assert.ok(inset / count > land.height * 0.077);
  }
});
