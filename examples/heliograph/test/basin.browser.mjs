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
    {
      eye: [-1450, 49, 4796],
      look: [-1340, 27, 4550],
      vehicle: [-1442, 46, 4778],
      rotation: [0.04, 2.73, 0.19],
    },
    {
      eye: [-7157.461976432842, 637, 5548.654091265803],
      look: [-7801.332480957798, 448, 6329.310720907016],
      active: 1,
      fov: 0.767,
      hide: true,
    },
    { eye: [-940, 49, 4796], look: [-830, 27, 4550], hide: true },
    {
      eye: [-3494.48, 453.99, -6372.65],
      look: [-3474.39, 448.67, -6352.49],
      fov: 0.525,
      time: 306,
      hide: true,
    },
    { eye: [-6402.31, 56, 5378.86], look: [-6411.1, 61, 5233.79], fov: 1.14, hour: 12, hide: true },
    {
      eye: [-2016, 391, 4626],
      look: [-2843, 425, 4835],
      fov: 0.809,
      hour: 0,
      active: 1,
      hide: true,
    },
    { eye: [5260, 83, 10803], look: [5180, 91, 10761], fov: 0.78, hide: true },
    { eye: [6032, 72.7, 11869], look: [6020, 70.5, 11849], fov: 0.87, hide: true },
    { eye: [7120, 67.6, 7040], look: [7138, 64, 7010], fov: 1.017, hide: true },
    { eye: [12830, 1939, -1489], look: [12848, 1935, -1568], active: 0.6 },
    { eye: [12804, 1938, -1564], look: [12248, 1980, -2920], time: 9.75, hide: true },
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
    assert.equal(s.wake?.dropped, 0, "Inspect the propulsion plume and particle budget");
    if (!shot.hide) assert.ok(s.wake.jets > 0 && s.wake.quads > 0);
    else assert.equal(s.wake.quads, 0);
    if (shot.time === 9.75) {
      assert.ok(s.atmosphere.flash?.color[2] > 1);
      assert.ok(s.weather.rain.active && s.weather.rain.drops > 8000);
      assert.ok(s.weather.rain.updates > 0 && s.weather.rain.bytes <= 256);
      assert.ok(s.weather.rain.vertexBytes <= 8 * 1024 * 1024);
      assert.ok(s.weather.energy > 0.75, JSON.stringify(s.weather));
      assert.ok(s.weather.segments >= 256 && s.weather.lights > 0 && s.weather.lights <= 3);
      assert.ok(s.lights >= s.weather.lights);
    } else {
      assert.equal(s.weather.segments, 0);
      assert.equal(s.weather.lights, 0);
    }
    assert.ok(s.partition.active > 0 && s.partition.active < 35);
    assert.equal(s.partition.failed + s.partition.blocked, 0);
    if (shot.eye[0] === -1450) {
      assert.ok(!s.weather.rain.active && s.weather.rain.updates === 0);
      assert.ok(s.local.triangles > 2, "The shipyard must be in range of the shore reflection");
      assert.ok(s.flora?.trees > 120 && s.flora.shadows > 100, "Missing oasis canopy or shadows");
      assert.ok(s.flora.ram > 0 && s.flora.ram < 6 * 1024 * 1024);
    }
    assert.equal(s.flora.blocked, 0);
    if (shot.eye[0] === -940) {
      assert.equal(s.local.triangles, 2, "Water reflections must use a local two-triangle surface");
    }
    if (shot.time === 306) {
      assert.ok(s.districts.rail.instances > 120);
      assert.ok(s.local.triangles > 0 && s.local.omitted === 0);
    }
    if (shot.fov === 1.14) assert.ok(s.districts.cascade.instances > 0);
    if (shot.eye[0] === 5260 || shot.eye[0] === 6032) {
      assert.ok(s.districts.oasis.instances > 800);
      assert.ok(s.districts.oasis.batches >= 12);
    }
    if (shot.eye[0] === -2016) {
      assert.ok(s.districts.relic.batches > 10);
      assert.ok(s.lights > 0, "Unlit floodgate");
    }
    if (shot.eye[0] === 15360)
      for (const key of ["rail", "relic", "cascade"]) assert.equal(s.districts[key].instances, 0);
    if (shot.eye[0] === 7120) {
      assert.ok(
        s.stones.every((n) => n > 0),
        JSON.stringify(s.stones),
      );
      for (const part of [s.scans[0], s.scans[1]])
        assert.ok(part.shadow.triangles > 0 && part.shadow.meshlets > 0, JSON.stringify(part));
      const moved = await page.evaluate(
        (shot) =>
          window.basin.snap({
            ...shot,
            eye: [7120, 67.6, 7039],
            look: [7138, 64, 7009],
            warmup: 0,
          }),
        shot,
      );
      assert.ok(moved.shadows.invalidated < moved.shadows.maxWrites, JSON.stringify(moved.shadows));
      for (const part of s.scans) {
        assert.ok(part.camera.triangles > 0, JSON.stringify(part));
        assert.equal(part.feedback.errors, 0);
      }
    }
    assert.equal(s.shadows.feedbackSource, "depth");
    assert.ok(s.shadows.feedback > 0, JSON.stringify(s.shadows));
    assert.equal(s.shadows.feedbackErrors, 0);
    if (shot.fov === 0.767) assert.ok(s.lights > 0, "Unlit suspension bridge");
    if (shot.eye[0] === 2048) {
      assert.ok(s.lights >= 15, "Unlit launch platform");
      assert.ok(s.irradiance?.cells.length >= 9, "Missing baked airport lighting");
      assert.ok(s.local?.valid && s.local.triangles > 0, "No local reflections near the terminal");
      assert.equal(s.local.omitted, 0);
    }
    if (shot.eye[0] === 12830) assert.ok(s.lights >= 12, "Unlit ridge platform");
    if (shot.eye[0] === -8386) assert.ok(s.lights > 0, "Unlit mine");
    if (shot.transit === 0.5) assert.ok(s.lights >= 20, "Unlit sun crown");
    assert.ok(s.relief.wanted > 0, JSON.stringify(s.relief));
    assert.equal(s.ram.denied, 0);
    assert.equal(s.atmosphere.multipleScattering, 1);
    assert.ok(s.atmosphere.diffuseBytes > 0 && s.atmosphere.dustOpticalDepth > 0);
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
  const run = await page.evaluate(() => window.basin.cross());
  assert.ok(run.crossings > 1 && run.minActive > 6, JSON.stringify(run));
  assert.ok(run.viewChanges > 5, JSON.stringify(run));
  assert.equal(run.failed, 0);
  assert.equal(run.denied, 0);
  assert.equal(run.frames, 144);
  assert.equal(run.skyChanges, run.frames, "A fast flight skipped a sky update");
  console.log("PASS heliograph · high speed streaming", JSON.stringify(run));
  console.log("PASS heliograph · 2K basin, moving clipmap, terrain feedback and sun transit");
}

export async function verifyBasin(context, review = checkFlight) {
  const root = await mkdtemp(join(tmpdir(), "crystal-basin-"));
  try {
    await build({
      entryPoints: {
        "flight-scene": "examples/heliograph/test/flight-scene.ts",
        "probe-worker": "examples/scenery/probe-worker.ts",
      },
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
