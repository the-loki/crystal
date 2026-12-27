import assert from "node:assert/strict";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

async function files() {
  const out = await build({
    absWorkingDir: fileURLToPath(new URL(".", import.meta.url)),
    entryPoints: { test: "./in-browser.ts", bake: "./bake-worker.ts", echo: "./echo-worker.ts" },
    conditions: ["crystal"],
    platform: "browser",
    bundle: true,
    write: false,
    outdir: ".",
    format: "esm",
  });
  return new Map(out.outputFiles.map((file) => [`/${basename(file.path)}`, file.text]));
}
export async function verifyJobs(context) {
  const scripts = await files();
  const page = await context.newPage();
  const workers = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1") return route.abort();
    const body = scripts.get(url.pathname);
    if (body) return route.fulfill({ contentType: "text/javascript", body });
    return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>jobs</title>" });
  });
  try {
    await page.goto("http://127.0.0.1", { waitUntil: "networkidle" });
    const { overlap, values } = await page.evaluate(async () =>
      (await import("./test.js")).parallel(),
    );
    assert.equal(workers.filter((url) => url.endsWith("/bake.js")).length, 2);
    assert.equal(values, 144 * 96 * 4 * 2);
    await page.evaluate(async () => (await import("./test.js")).recovery());
    console.log(`PASS jobs · ${values} half floats · ${overlap.toFixed(1)} ms bake overlap`);
  } finally {
    await page.close();
  }
}
