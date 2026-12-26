import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

export async function withBrowser(run) {
  const dir = await mkdtemp(join(tmpdir(), "crystal-browser-"));
  const args =
    process.platform === "linux"
      ? [
          "--enable-unsafe-webgpu",
          "--use-angle=vulkan",
          "--enable-features=Vulkan",
          "--disable-vulkan-surface",
          "--ignore-gpu-blocklist",
        ]
      : [];
  try {
    const context = await chromium.launchPersistentContext(dir, {
      executablePath: process.env.CHROMIUM_PATH ?? chromium.executablePath(),
      headless: true,
      serviceWorkers: "block",
      args,
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    try {
      return await run(context);
    } finally {
      await context.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
