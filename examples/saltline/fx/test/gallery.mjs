import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";
import { serve } from "../../../../scripts/server.mjs";

const root = await mkdtemp(join(tmpdir(), "crystal-speed-"));
const gallery = await mkdtemp(join(tmpdir(), "crystal-speed-gallery-"));
console.log("Gallery", gallery);
try {
  await build({
    entryPoints: ["examples/saltline/fx/test/browser.ts"],
    bundle: true,
    format: "esm",
    conditions: ["crystal"],
    outfile: join(root, "run.js"),
  });
  const file = "jolt-physics.wasm-compat.js";
  await cp(
    join("packages/gameplay/physics/node_modules/jolt-physics/dist", file),
    join(root, file),
  );
  await writeFile(
    join(root, "index.html"),
    '<!doctype html><link rel="icon" href="data:,"><title>Speed</title>',
  );
  const host = await serve(root, 0);
  try {
    await withBrowser(async (context) => {
      const page = await context.newPage();
      page.on("console", (message) => console.log(message.text()));
      await page.exposeFunction("save", async (name, data) => {
        if (!/^[a-z]+$/.test(name)) throw Error("Illegal file name");
        await writeFile(join(gallery, `${name}.png`), Buffer.from(data, "base64"));
      });
      await page.goto(host.url);
      await page.evaluate(async () => {
        const { run } = await import("/run.js");
        await run(window.save);
      });
    });
  } finally {
    await host.close();
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
