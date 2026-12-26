import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
import { withBrowser } from "./browser.mjs";
import { serve } from "./server.mjs";

export async function verifyScenery(context) {
  const root = await mkdtemp(join(tmpdir(), "crystal-scenery-"));
  try {
    const pages = ["saltline", "veilward"];
    await build({
      entryPoints: ["examples/scenery/test/browser.ts"],
      bundle: true,
      format: "esm",
      outdir: root,
      conditions: ["crystal"],
    });
    for (const scene of pages) {
      await cp(`examples/${scene}/assets`, join(root, scene, "assets"), { recursive: true });
      await writeFile(join(root, scene, "index.html"), "<!doctype html><title>Materials</title>");
    }
    const host = await serve(root, 0);
    try {
      for (const scene of pages) {
        const page = await context.newPage();
        try {
          await page.goto(`${host.url}/${scene}/`);
          const run = (broken) =>
            page.evaluate(async (test) => {
              const { exercise } = await import("/browser.js");
              return exercise(location.pathname === "/saltline/", test);
            }, broken);
          const bytes = await run(false);
          if (scene === "saltline")
            await page.evaluate(async () => {
              const { checkStage } = await import("/browser.js");
              await checkStage();
            });
          await page.route("**/*-orm.webp", (route) =>
            route.fulfill({ contentType: "image/webp", body: "changed" }),
          );
          await run(true);
          console.log(`PASS ${scene} · ${bytes} texture bytes · integrity and teardown`);
        } finally {
          await page.close();
        }
      }
    } finally {
      await host.close();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

if (import.meta.main) await withBrowser(verifyScenery);
