import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

const { outputFiles } = await build({
  entryPoints: ["examples/heliograph/wake/test/chart.ts"],
  bundle: true,
  conditions: ["crystal"],
  format: "esm",
  write: false,
});

await withBrowser(async (context) => {
  const page = await context.newPage();
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1") return route.abort();
    if (url.pathname === "/check.js")
      return route.fulfill({ contentType: "text/javascript", body: outputFiles[0].text });
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Wake test</title>",
    });
  });
  await page.goto("http://127.0.0.1/");
  await page.evaluate(async () => (await import("/check.js")).verify());
});
console.log("PASS HR-07 exhaust, scan response and repeatable release");
