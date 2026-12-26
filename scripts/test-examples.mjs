import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withBrowser } from "./browser.mjs";
import { buildExamples, scenes } from "./examples.mjs";
import { verifyGallery } from "./gallery.browser.mjs";
import { serve } from "./server.mjs";

async function checkIsolation(context, server) {
  const probe = await context.newPage();
  try {
    await probe.goto(`${server.url}/probe.html`);
    const registered = await probe.evaluate(async () => {
      await navigator.serviceWorker.register("/probe.js");
      return (await navigator.serviceWorker.getRegistrations()).length;
    });
    assert.equal(registered, 0, "Unexpected persistent background worker");
  } finally {
    await probe.close();
  }
}

const names = process.argv.length > 2 ? process.argv.slice(2) : scenes();
const out = await mkdtemp(join(tmpdir(), "crystal-examples-"));

async function verifyScene(context, server, name) {
  const { verify } = await import(`../examples/${name}/test/browser.mjs`);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/*", (route) => {
    const target = new URL(route.request().url());
    if (target.origin === server.url) return route.continue();
    errors.push(`Unexpected request to ${target.origin}`);
    return route.abort();
  });
  try {
    await page.goto(`${server.url}/${name}/?paused`, { waitUntil: "networkidle" });
    await page.waitForFunction(
      () => document.documentElement.dataset.ready === "true" && window.crystal,
      undefined,
      { timeout: 30000 },
    );
    assert.equal(await page.evaluate(() => crossOriginIsolated), true);
    await verify(page);
    const [gpu, game] = await page.evaluate(() =>
      Promise.all([
        window.crystal.invoke("gpu.inspect", {}),
        window.crystal.invoke("game.status", {}),
      ]),
    );
    assert.ok(gpu.ok && game.ok);
    assert.equal(gpu.value.lost, false);
    assert.deepEqual(gpu.value.issues, []);
    assert.equal(game.value.lastError, "");
    assert.deepEqual(errors, []);
    console.log(`PASS ${name} · ${gpu.value.adapter} · ${gpu.value.frame} frames`);
  } catch (error) {
    if (errors.length) console.error(errors.slice(0, 6));
    throw error;
  } finally {
    await page.close();
  }
}

try {
  const rows = await buildExamples(out, { names });
  assert.ok(rows.length, "No examples found");
  for (const row of rows) {
    if (row.name !== "pinball")
      assert.equal(
        row.inputs.some((input) => input.includes("/jolt-physics/")),
        false,
      );
  }
  await writeFile(join(out, "probe.html"), "<!doctype html><title>Worker policy</title>");
  await writeFile(join(out, "probe.js"), "");
  const server = await serve(out, 0);
  try {
    await withBrowser(async (context) => {
      await checkIsolation(context, server);
      if (names.length === scenes().length) await verifyGallery(context, server, names);
      for (const name of names) await verifyScene(context, server, name);
    });
  } finally {
    await server.close();
  }
} finally {
  await rm(out, { recursive: true, force: true });
}
