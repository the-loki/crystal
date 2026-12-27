import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { withBrowser } from "../../../../scripts/browser.mjs";

test("A trusted click opens the dormant mixer and its output stream has one audio track", async () => {
  const bundle = await build({
    entryPoints: ["packages/gameplay/audio/src/index.ts"],
    format: "esm",
    bundle: true,
    conditions: ["crystal"],
    write: false,
  });
  await withBrowser(async (context) => {
    const page = await context.newPage();
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://127.0.0.1") return route.abort();
      if (url.pathname === "/audio.js")
        return route.fulfill({ contentType: "text/javascript", body: bundle.outputFiles[0].text });
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><button>Unlock audio</button>",
      });
    });
    await page.goto("http://127.0.0.1/", { waitUntil: "networkidle" });
    const before = await page.evaluate(async () => {
      const { Mixer } = await import("/audio.js");
      const mixer = new Mixer({ volume: 0 });
      mixer.add("spray", { kind: "wave", seconds: 0.2 });
      window.mixer = mixer;
      const allowed = await mixer.unlock(new MouseEvent("click"));
      const played = mixer.play("spray");
      document.querySelector("button").onclick = async (e) => {
        window.ready = await mixer.unlock(e);
      };
      return [allowed, played === undefined, !mixer.context, mixer.inspect().state];
    });
    assert.deepEqual(before, [false, true, true, "locked"]);
    await page.getByRole("button").click();
    await page.waitForFunction(() => window.ready === true);
    const after = await page.evaluate(async () => {
      const mixer = window.mixer;
      const context = mixer.context;
      const destination = context.createMediaStreamDestination();
      const detach = mixer.tap(destination);
      const voice = mixer.play("spray", { loop: true });
      const state = mixer.inspect().state;
      const tracks = destination.stream.getAudioTracks();
      detach();
      detach();
      for (const track of tracks) track.stop();
      await mixer.dispose();
      return [state, !!voice, tracks.length, context.state, mixer.inspect().active];
    });
    assert.deepEqual(after, ["running", true, 1, "closed", 0]);
  });
});
