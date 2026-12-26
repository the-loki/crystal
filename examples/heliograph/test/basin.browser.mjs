import { strict as assert } from "node:assert";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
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

async function checkFlight(page) {
  const requests = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/assets/relief/")) requests.push(path);
  });
  const photos = [
    { eye: [2048, 570, 8516], look: [2048, 430, 7516] },
    { eye: [-8420, 611, -3540], look: [-8720, 105, -5350] },
    { eye: [-8386, 302, -4997], look: [-8683, 150, -5527], hide: true, fov: 0.579 },
    { eye: [1104, 356, -7950], look: [1200, 548, -8750], transit: 0.5, active: 1 },
    { eye: [15360, 2970, -15500], look: [0, 800, -10500], sky: { clouds: false }, hide: true },
    { eye: [15360, 2970, -15500], look: [0, 800, -10500], hide: true },
  ];
  const hashes = new Set();
  let clearContrast = 0;
  for (const shot of photos) {
    const s = await page.evaluate((shot) => window.basin.snap(shot), shot);
    assert.equal(s.width, 2560);
    assert.equal(s.height, 1440);
    if (hashes.size === photos.length - 1)
      assert.ok(s.contrast < clearContrast, "Inside the bank the peaks should lose contrast");
    else assert.ok(s.contrast > 120, JSON.stringify(s));
    if (shot.sky) clearContrast = s.contrast;
    assert.ok(s.map.levels >= 8);
    assert.ok(s.shadows.feedback > 0, JSON.stringify(s.shadows));
    assert.equal(s.shadows.feedbackErrors, 0);
    if (shot.eye[0] === -8386) assert.ok(s.lights > 0, "Unlit mine");
    if (shot.transit === 0.5) assert.ok(s.lights >= 20, "Unlit sun crown");
    assert.ok(s.relief.wanted > 0, JSON.stringify(s.relief));
    assert.equal(s.ram.denied, 0);
    assert.equal(s.clouds.attached, true);
    assert.equal(s.clouds.valid, shot.sky?.clouds !== false);
    assert.equal(s.skyShadow.enabled, shot.sky?.clouds !== false);
    assert.equal(s.relief.failed, 0);
    assert.equal(s.relief.missing, 0);
    hashes.add(s.digest);
  }
  assert.equal(hashes.size, photos.length);
  assert.ok(requests.length > 40, "Route never left the tile pool");
  assert.equal(new Set(requests).size, requests.length, "Fetched a verified tile twice");
  console.log("PASS heliograph · 2K basin, moving clipmap, terrain feedback and sun transit");
}

export async function verifyBasin(context, review = checkFlight) {
  const root = await mkdtemp(join(tmpdir(), "crystal-basin-"));
  try {
    await build({
      entryPoints: ["examples/heliograph/test/flight-scene.ts"],
      bundle: true,
      format: "esm",
      conditions: ["crystal"],
      outdir: root,
    });
    await cp("examples/heliograph/assets", join(root, "assets"), { recursive: true });
    await writeFile(
      join(root, "index.html"),
      '<!doctype html><link rel="icon" href="data:,"><title>Basin</title>',
    );
    const host = await serve(root, 0);
    try {
      const page = await context.newPage();
      try {
        await page.setViewportSize({ width: 2560, height: 1440 });
        page.on("console", (m) => {
          if (m.type() === "error") console.error(m.text());
        });
        await page.goto(host.url);
        const means = await page.evaluate(inspectNormals);
        for (const { x, y, detail } of means) {
          assert.ok(Math.max(Math.abs(x - 127.5), Math.abs(y - 127.5)) < 3, JSON.stringify(means));
          assert.ok(detail > 65);
        }
        console.log("PASS heliograph · centered terrain normals");
        await page.evaluate(async () => {
          const { start } = await import("/flight-scene.js");
          window.basin = await start();
        });
        await review(page);
        const left = await page.evaluate(() => window.basin.close());
        assert.equal(left.count, 0, JSON.stringify(left));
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
