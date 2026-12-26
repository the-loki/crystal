import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

const bundle = await build({
  entryPoints: ["examples/heliograph/craft/test/chart.ts"],
  format: "esm",
  bundle: true,
  conditions: ["crystal"],
  write: false,
});
await withBrowser(async (context) => {
  const page = await context.newPage();

  await page.route("**/*", (route) => {
    if (route.request().url() !== "http://127.0.0.1/") return route.abort();
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>HR-07</title>",
    });
  });
  await page.goto("http://127.0.0.1/");
  await page.evaluate(async (code) => {
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    try {
      const { verify } = await import(url);
      await verify();
    } finally {
      URL.revokeObjectURL(url);
    }
  }, bundle.outputFiles[0].text);
});
console.log("PASS Heliograph aircraft materials");
