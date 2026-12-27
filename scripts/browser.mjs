import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

export async function withBrowser(run, signal) {
  signal?.throwIfAborted();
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
      headless: process.env.CHROMIUM_HEADED !== "1",
      // Let an interruptible caller finish cleanup before its process exits.
      ...(signal && {
        handleSIGINT: false,
        handleSIGTERM: false,
        handleSIGHUP: false,
      }),
      serviceWorkers: "block",
      args,
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    let closing;
    const cancel = () => {
      closing = context.close().catch(() => {});
    };
    try {
      signal?.throwIfAborted();
      signal?.addEventListener("abort", cancel, { once: true });
      return await run(context);
    } finally {
      signal?.removeEventListener("abort", cancel);
      await (closing ?? context.close());
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
