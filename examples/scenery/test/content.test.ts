import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseGLB } from "@crystal/gltf";
import { Memory } from "@crystal/resources";
import { coastAssets } from "../../saltline/content.ts";
import { templeAssets } from "../../veilward/content.ts";
import { type Archive, expand, validateAsset } from "../index.ts";

async function validate(scene: string, archive: Archive) {
  const root = new URL(`../../${scene}/assets/`, import.meta.url);
  const files = await readdir(root);
  const memory = new Memory();
  let triangles = 0;
  let bytes = 0;
  for (const [name, entry] of Object.entries(archive)) {
    validateAsset(name, entry);
    const data = await readFile(new URL(name, root));
    assert.equal(data.length, entry.bytes);
    bytes += data.length;
    assert.equal(createHash("sha256").update(data).digest("base64"), entry.sha256);
    if (entry.kind === "geometry") {
      const decoded = await expand(new Blob([Uint8Array.from(data)]), entry.unpacked);
      const glb = parseGLB(decoded, { memory });
      try {
        for (const { mesh } of glb.primitives) triangles += mesh.indices.length / 3;
        assert.ok(glb.primitives.length > 0);
      } finally {
        glb.destroy();
      }
    } else {
      assert.equal(data.toString("ascii", 0, 4), "RIFF");
      assert.equal(data.toString("ascii", 8, 12), "WEBP");
      assert.ok(entry.width <= 2048 && entry.height <= 2048);
    }
  }
  assert.deepEqual(
    files.filter((n) => /\.webp$|\.glb\.gz$/.test(n)).sort(),
    Object.keys(archive).sort(),
  );
  assert.equal(memory.status().count, 0);
  assert.ok(bytes < 20 * 1024 ** 2, "unexpectedly large demo");
  return triangles;
}

test("photogrammetry, roughness, color and normal maps match the local integrity manifests", async () => {
  assert.ok((await validate("saltline", coastAssets)) > 461824);
  assert.ok((await validate("veilward", templeAssets)) > 60000);
});
test("asset names stay local and decompression obeys the declared staging budget", async () => {
  const entry = Object.values(coastAssets)[0];
  for (const file of ["//other.example/file.webp", "../cliff.webp", "a?b", "x.txt", "%2F.wasm"])
    assert.throws(() => validateAsset(file, entry));
  const data = await readFile(new URL("../../saltline/assets/cliff.glb.gz", import.meta.url));
  const body = new Blob([Uint8Array.from(data)]);
  await assert.rejects(expand(body, 1024), /size/);
  await assert.rejects(expand(body, 32 * 1024 ** 2), /size/);
});
