import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { pageAt, pageCount, pageId } from "@crystal/pages";
import { packRelief, unpackRelief } from "../terrain/relief.ts";
import { reliefPages } from "../terrain/relief-pages.ts";

test("all relief mip borders match adjacent interiors byte for byte", () => {
  assert.equal(reliefPages.length, pageCount(3));
  const tiles = reliefPages.map(({ bytes, sha256 }, i) => {
    const src = readFileSync(new URL(`../assets/relief/${i}.bin.gz`, import.meta.url));
    assert.equal(src.length, bytes);
    assert.equal(createHash("sha256").update(src).digest("base64"), sha256);
    const tile = unpackRelief(gunzipSync(src, { maxOutputLength: 258 ** 2 * 2 }));
    assert.equal(tile.length, 258 ** 2 * 4);
    return Buffer.from(tile.buffer);
  });
  for (let i = 1; i < tiles.length; i++) {
    const { level, x, y } = pageAt(i);
    const stride = 258 * 4;
    if (x > 0) {
      const west = tiles[pageId(level, x - 1, y)];
      for (let j = 0; j < 258 * stride; j += stride)
        assert.equal(tiles[i].readBigUInt64LE(j), west.readBigUInt64LE(j + 256 * 4));
    }
    if (y > 0)
      assert.ok(
        tiles[i]
          .subarray(0, 2 * stride)
          .equals(tiles[pageId(level, x, y - 1)].subarray(stride * 256)),
      );
  }
  const unique = new Set(tiles.map((t) => createHash("sha256").update(t).digest("hex")));
  assert.equal(unique.size, tiles.length);
});

test("relief mip payloads retain four terrain channels in two bytes per texel", () => {
  const source = Uint8Array.from(
    { length: 65536 * 4 },
    (_, i) => (((i >> 2) >> ((i % 4) * 4)) & 15) * 17,
  );
  const packed = packRelief(source);
  assert.equal(packed.length, source.length / 2);
  assert.deepEqual(unpackRelief(packed), source);
  assert.throws(() => unpackRelief(new Uint8Array(3)), RangeError);
});
