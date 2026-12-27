import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

const basin = gunzipSync(await readFile("examples/heliograph/assets/basin.bin.gz"));
const { outputFiles } = await build({
  entryPoints: ["examples/heliograph/oasis/test/check.ts"],
  bundle: true,
  conditions: ["crystal"],
  format: "esm",
  write: false,
});
await withBrowser(async (context) => {
  const page = await context.newPage();
  await page.route("**/*", (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== "http://127.0.0.1") return route.abort();
    if (pathname === "/check.js")
      return route.fulfill({ contentType: "text/javascript", body: outputFiles[0].text });
    if (pathname === "/terrain")
      return route.fulfill({ contentType: "application/octet-stream", body: basin });
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Oasis</title>",
    });
  });
  await page.goto("http://127.0.0.1/");
  await page.evaluate(async () => (await import("/check.js")).verify());
});
console.log(
  "PASS oasis water, wet shore, salt crust, daylight, downwash, takeoff, deterministic replay and teardown",
);
