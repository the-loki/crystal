import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

const files = new Map();
const { outputFiles } = await build({
  entryPoints: {
    check: "examples/heliograph/flight/test/worker.ts",
    worker: "packages/gameplay/physics/src/worker.ts",
  },
  bundle: true,
  conditions: ["crystal"],
  format: "esm",
  outdir: "flight-test",
  write: false,
});
for (const file of outputFiles) files.set(`/${basename(file.path)}`, Buffer.from(file.contents));
const compat = "jolt-physics.wasm-compat.js";
files.set(
  `/${compat}`,
  await readFile(`packages/gameplay/physics/node_modules/jolt-physics/dist/${compat}`),
);
files.set("/basin.bin.gz", await readFile("examples/heliograph/assets/basin.bin.gz"));

await withBrowser(async (context) => {
  const page = await context.newPage();
  page.on("console", (m) => console.log(m.text()));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1") return route.abort();
    if (url.pathname === "/")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>HR-07 worker</title>",
      });
    const body = files.get(url.pathname);
    return body
      ? route.fulfill({
          body,
          contentType: url.pathname.endsWith(".gz")
            ? "application/octet-stream"
            : "text/javascript",
        })
      : route.abort();
  });
  await page.goto("http://127.0.0.1/");
  const metrics = await page.evaluate(async () =>
    Promise.race([
      (await import("/check.js")).verify(),
      new Promise((_, reject) =>
        setTimeout(() => reject(Error("Flight worker test timed out")), 30000),
      ),
    ]),
  );
  console.log("PASS HR-07 over the basin", metrics);
  const trip = await page.evaluate(async () =>
    Promise.race([
      (await import("/check.js")).tour(),
      new Promise((_, reject) => setTimeout(() => reject(Error("Survey failed to finish")), 45000)),
    ]),
  );
  if (
    trip.ticks > 60 * 480 ||
    trip.leg !== 5 ||
    trip.recoveries ||
    trip.range < 80000 ||
    trip.phase !== "report" ||
    !trip.under ||
    trip.jump
  )
    throw Error(JSON.stringify(trip));
  console.log("PASS HR-07 six contacts", trip);
});
