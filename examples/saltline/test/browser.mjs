import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { verifyScans } from "../../scenery/test/geometry.mjs";
import { verifyLighting } from "../../scenery/test/lighting.mjs";
import { verifySound } from "../../sound/test/controls.mjs";

export async function verify(page) {
  const call = async (id, input = {}) => {
    const reply = await page.evaluate(([id, args]) => window.crystal.invoke(id, args), [id, input]);
    assert.ok(reply.ok, JSON.stringify(reply));
    return reply.value;
  };
  const step = (count) => call("game.step", { count }),
    read = () => call("race.state");
  await verifySound(page);
  await verifyScans(page, call, 1);
  await verifyLighting(call, 6);
  const clouds = await call("stage.clouds.shadow.stats");
  assert.ok(clouds.enabled && clouds.builds > 0 && clouds.vram < 1024 * 1024);
  assert.equal((await read()).phase, "showcase");
  const probe = await call("stage.local.stats");
  assert.ok(probe.valid && probe.instances > 0 && probe.instances <= probe.capacity);
  const initial = await call("race.stats");
  const lamps = await call("stage.lights.list");
  assert.equal(lamps.items.filter((lamp) => lamp.type === "spot").length, 2);
  assert.equal(lamps.total, 4, "Hidden rivals should have no lights");
  assert.ok(initial.spectators > 300 && initial.spectators < 500);
  assert.ok(initial.visible > 50 && initial.town.buildings > 490 && initial.grove.plants > 10000);
  assert.equal((await call("stage.graph.stats")).selection.resolution, "native");
  await page.keyboard.down("w");
  await step(80);
  assert.equal((await read()).phase, "countdown");
  await step(134);
  assert.equal((await call("race.car", { index: 0 })).telemetry.wheels.length, 4);
  await page.keyboard.down("Space");
  await page.keyboard.down("a");
  await step(21);
  await page.keyboard.up("a");
  await step(34);
  await step(1);
  const motion = await call("stage.motion.stats");
  assert.ok((await call("stage.clouds.shadow.stats")).builds > clouds.builds);
  assert.ok(motion.valid && motion.layerBytes > 0);
  await call("stage.motion.set", { mode: "off" });
  assert.equal((await call("stage.motion.stats")).layerBytes, 0);
  const jets = (await call("race.stats")).effects;
  assert.ok(jets.flames > 0 || jets.embers > 0);
  assert.equal(jets.dropped, 0);
  const lighting = await call("stage.lights.grid");
  assert.ok(lighting.lights > 2 && !lighting.dropped && !lighting.overflowTiles);
  await step(66);
  const run = await read();
  assert.equal(run.phase, "race");
  assert.ok((await call("stage.local.stats")).captures > probe.captures);
  assert.ok(run.player.speed > 15 && run.player.lane > 0.6);
  await page.keyboard.up("Space");
  await page.keyboard.up("w");
  await page.keyboard.press("r");
  await step(3);
  assert.equal((await read()).player.penalty, 1.5);
  await page.keyboard.press("x");
  await step(30);
  assert.equal((await read()).phase, "showcase");
  assert.equal((await call("race.stats")).effects.alive, 0);
  await page.mouse.move(540, 279);
  await page.mouse.down();
  await page.mouse.move(377, 213);
  await step(1);
  assert.notEqual((await read()).look[0], 0);
  await page.mouse.up();
  await step(1);
  assert.equal((await read()).look[0], 0);
  await page.keyboard.down("w");
  for (let i = 0; i < 6; i++) await step(530);
  await page.keyboard.up("w");
  const final = await read();
  assert.equal(final.phase, "finish");
  assert.equal(final.splits.length, 4);
  assert.equal(final.player.done, final.elapsed);
  assert.equal((await call("resources.status")).denied, 0);
  assert.deepEqual((await call("gpu.inspect")).issues, []);
  await verifyHarbor(page, call, step);
}

async function verifyHarbor(page, call, step) {
  await page.setViewportSize({ width: 2560, height: 1440 });
  const harbor = new URL(page.url());
  harbor.searchParams.set("motion", "off");
  await page.goto(harbor.href, { waitUntil: "networkidle" });
  await page.waitForFunction(() => document.documentElement.dataset.ready === "true");
  assert.equal((await call("stage.motion.stats")).settings.mode, "off");
  const tape = JSON.parse(
    await readFile(new URL("../../replays/saltline.json", import.meta.url), "utf8"),
  );
  const events = tape.events.filter((e) => e.tick <= 1278);
  events.push({
    tick: 1279,
    inputs: [
      { type: "drive", left: 0, gas: 0, brake: 1, boost: false, handbrake: false },
      { type: "camera" },
      { type: "camera" },
      { type: "hud" },
    ],
  });
  await call("replay.play", { tape: { ...tape, events, endTick: 1730 }, mode: "load" });
  for (const count of [500, 500, 124]) await step(count);
  for (let i = 0; i < 8; i++) await step(1);
  await checkBridge(call);
  await step(146);
  await step(386);
  const state = await call("race.state");
  assert.ok(Math.abs(state.player.distance - 864.15) < 0.1);
  for (let i = 0; i < 19; i++) await step(1);
  // Warm lamps inside the two adjacent shop windows, past the bridge.
  const lamps = [[], []];
  for (let i = 0; i < 16; i++) {
    await step(1);
    for (const [j, x] of [1840, 1915].entries()) {
      const { rgba, width, height } = await call("gpu.sample", { x, y: 538 });
      assert.deepEqual([width, height], [2560, 1440]);
      lamps[j].push(rgba[0]);
    }
  }
  for (const lamp of lamps) {
    const low = Math.min(...lamp),
      high = Math.max(...lamp);
    assert.ok(low > 68 && high - low < 30, `Flickering shop windows: ${JSON.stringify(lamps)}`);
  }
}

// Sample the asphalt across the hood, including the low sun's reflection.
async function checkBridge(call) {
  const samples = [];
  for (const y of [857, 927])
    for (let x = 808; x <= 1788; x += 49) {
      const { rgba } = await call("gpu.sample", { x, y });
      samples.push(Math.max(...rgba.slice(0, 3)));
    }
  const clipped = samples.filter((v) => v >= 250).length;
  assert.ok(clipped <= 3, `Bridge glare clipped ${clipped}/${samples.length} samples`);
  assert.ok(Math.max(...samples) - Math.min(...samples) > 68, "Lost light and shade on the bridge");
}
