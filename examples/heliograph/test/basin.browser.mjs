import { strict as assert } from "node:assert";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withBrowser } from "../../../scripts/browser.mjs";
import { serve } from "../../../scripts/server.mjs";

async function inspectNormals() {
  const image = new Image();
  image.src = "assets/ground-relief.webp";
  await image.decode();
  const ctx = new OffscreenCanvas(2048, 2048).getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return Array.from({ length: 4 }, (_, i) => {
    const { data } = ctx.getImageData(64 + 1024 * (i % 2), 64 + 1024 * (i >> 1), 896, 896);
    let r = 0,
      g = 0,
      s = 0;
    for (let j = 0; j < data.length; j += 4) {
      r += data[j];
      g += data[j + 1];
      s += (data[j] - 128) ** 2 + (data[j + 1] - 128) ** 2;
    }
    return { x: (r * 4) / data.length, y: (g * 4) / data.length, detail: (s * 4) / data.length };
  });
}

export async function verifyBasin(context) {
  const root = await mkdtemp(join(tmpdir(), "crystal-basin-"));
  try {
    await cp("examples/heliograph/assets", join(root, "assets"), { recursive: true });
    await writeFile(join(root, "index.html"), "<!doctype html><title>Basin</title>");
    const host = await serve(root, 0);
    try {
      const page = await context.newPage();
      try {
        await page.setViewportSize({ width: 2560, height: 1440 });
        await page.goto(host.url);
        const means = await page.evaluate(inspectNormals);
        for (const { x, y, detail } of means) {
          assert.ok(Math.max(Math.abs(x - 127.5), Math.abs(y - 127.5)) < 3, JSON.stringify(means));
          assert.ok(detail > 65);
        }
        console.log("PASS heliograph · centered terrain normals");
      } finally {
        await page.close();
      }
    } finally {
      await host.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

if (import.meta.main) await withBrowser(verifyBasin);
