import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { validateAsset } from "@crystal/scenery";
import { desertMaterials, rockDirectory } from "../terrain/content.ts";

const folder = new URL("../assets/", import.meta.url);
function checked(name: string, entry: { bytes: number; sha256: string }) {
  const data = readFileSync(new URL(name, folder));
  assert.equal(data.length, entry.bytes);
  assert.equal(createHash("sha256").update(data).digest("base64"), entry.sha256);
  return data;
}
test("both terrain atlases and the three scan materials have pinned dimensions and hashes", () => {
  let size = 0;
  for (const [name, entry] of Object.entries(desertMaterials)) {
    validateAsset(name, entry);
    const bytes = checked(name, entry);
    size += bytes.length;
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  assert.ok(size < 10 * 1024 ** 2);
  assert.equal(desertMaterials["ground-base.webp"].width, 2048);
  assert.equal(desertMaterials["ground-relief.webp"].width, 2048);
});

test("every shipped geology cluster belongs to one of the three surveyed models", () => {
  const index = checked("rocks/index.cgb", rockDirectory);
  const body = JSON.parse(gunzipSync(index, { maxOutputLength: 2 ** 22 }).toString());
  assert.equal(body.parts.length, 3);
  const files = new Set(readdirSync(new URL("rocks/", folder)));
  files.delete("index.cgb");
  for (const part of body.parts) {
    assert.ok(part.manifest.pages.length > 5);
    const { pages } = part.manifest;
    const leaves = pages.reduce(
      (n: number, p: { children: number[]; triangles: number }) =>
        n + (p.children.length ? 0 : p.triangles),
      0,
    );
    assert.ok(pages[0].triangles < 0.04 * leaves, JSON.stringify(pages[0]));
    for (const item of part.blocks) {
      const file = `${Buffer.from(item.sha256, "base64").toString("base64url")}.cgb`;
      assert.ok(files.delete(file));
      const block = checked(`rocks/${file}`, item);
      assert.equal(gunzipSync(block, { maxOutputLength: item.unpacked }).length, item.unpacked);
    }
  }
  assert.equal(files.size, 0);
});

test("The basin uses one compact relief texture with an explicit size and no color conversion", () => {
  const beds = desertMaterials["beds.webp"];
  assert.equal(beds.kind, "data");
  assert.deepEqual([beds.width, beds.height], [2048, 2048]);
  assert.ok(beds.bytes < 3 * 1024 ** 2);
});
