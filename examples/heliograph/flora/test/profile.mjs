import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

const root = "examples/heliograph";
const { outputFiles } = await build({
  entryPoints: [`${root}/flora/test/profile.ts`],
  bundle: true,
  conditions: ["crystal"],
  format: "esm",
  write: false,
});
const map = await readFile(`${root}/assets/basin.bin.gz`);

await withBrowser(async (context) => {
  const page = await context.newPage();
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== "http://127.0.0.1") return route.abort();
    if (u.pathname === "/")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>Basin plants</title>",
      });
    if (u.pathname === "/profile.js")
      return route.fulfill({ contentType: "text/javascript", body: outputFiles[0].text });
    if (u.pathname === "/basin.bin.gz")
      return route.fulfill({ contentType: "application/octet-stream", body: map });
    return route.abort();
  });
  await page.goto("http://127.0.0.1/");
  const result = await page.evaluate(async () => (await import("/profile.js")).measure());
  console.log(JSON.stringify(result, null, 2));
  assert.equal(result.remaining, 0);
  assert.equal(result.denied, 0);
  assert.ok(
    result.paths.every((p) => p.peak.tiles > 0 && p.peak.visible > 0 && p.peak.triangles > 100),
  );
  if (result.timer === "available")
    assert.ok(result.paths.every((p) => p.gpu.p50 > 0 && p.gpu.p95 >= p.gpu.p50));
  assert.ok(result.still.flips.p95 < result.width * result.height * 0.001);
  assert.ok(result.still.moving > 100 && result.still.frozen === 0);
});
