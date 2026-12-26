import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { withBrowser } from "../../../scripts/browser.mjs";

const dir = await mkdtemp(join(tmpdir(), "crystal-grove-"));
console.log("Gallery", dir);
const bundle = await build({
  entryPoints: ["examples/flora/test/browser.ts"],
  format: "esm",
  bundle: true,
  conditions: ["crystal"],
  write: false,
});
await withBrowser(async (context) => {
  const page = await context.newPage();
  page.on("console", (msg) => console.log(msg.text()));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1") return route.abort();
    if (url.pathname === "/run.js")
      return route.fulfill({ contentType: "text/javascript", body: bundle.outputFiles[0].text });
    return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Grove</title>" });
  });
  await page.exposeFunction("photo", async (name, data) => {
    if (!/^[a-z-]+$/.test(name)) throw Error("Invalid shot");
    await writeFile(join(dir, `${name}.png`), Buffer.from(data, "base64"));
  });
  await page.goto("http://127.0.0.1/", { waitUntil: "networkidle" });
  await page.evaluate(async () => {
    const { run } = await import("/run.js");
    await run(window.photo);
  });
});
