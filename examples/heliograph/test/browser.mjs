import assert from "node:assert/strict";
import { verifyLighting } from "../../scenery/test/lighting.mjs";
import { verifySound } from "../../sound/test/controls.mjs";

async function complete(page, call) {
  const step = (count) => call("game.step", { count });
  const read = () => call("survey.state");
  await page.keyboard.press("Enter");
  await step(180);
  let s = await read();
  assert.ok(s.director && s.flight.speed > 160 && s.position[2] < 8300);
  assert.equal(s.target.code, "L03");
  const readout = await call("survey.ui");
  assert.ok(readout.sprites > 60 && readout.drawCalls < 25, "Flight instruments");
  const { wake } = await call("survey.stats");
  assert.ok(wake?.jets > 0 && !wake.dropped);
  assert.ok(readout.fix?.code === "L03");
  assert.ok(readout.fix.x > 0 && readout.fix.x < 2560 && readout.fix.y > 0 && readout.fix.y < 1440);
  assert.ok(readout.targets.some((t) => t.action === "map"));
  await page.keyboard.press("h");
  await step(1);
  assert.equal((await call("survey.ui")).sprites, 0);
  await page.keyboard.press("h");
  await step(1);
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 28 && !s.locked; j++) {
      await step(Math.min(600, Math.max(92, Math.floor(s.target.remaining / 5.2))));
      s = await read();
      assert.equal(s.flight.crashed, false, JSON.stringify({ leg: i, at: s.position }));
    }
    assert.equal(s.leg, i);
    assert.ok(
      s.locked,
      JSON.stringify({
        target: s.target,
        node: s.node,
        at: s.position,
        speed: s.flight.speed,
        heading: s.flight.heading,
      }),
    );
    const scan = await call("survey.ui");
    assert.ok(scan.targets.some((t) => t.action === "scan"));
    if (i === 1) await page.mouse.move(1280, 1266);
    if (i === 1) await page.mouse.down();
    else await page.keyboard.down("Space");
    await step(68);
    s = await read();
    assert.ok(s.stationData[i].signal > 0.25 && s.stationData[i].signal < 1);
    await step(107);
    if (i === 1) await page.mouse.up();
    else await page.keyboard.up("Space");
    assert.equal((await read()).phase, "link");
    await step(157);
    s = await read();
    assert.equal(s.stationData[i].signal, 1);
  }
  assert.equal(s.phase, "totality");
  await step(325);
  const sky = await call("stage.sky.stats");
  assert.ok(sky.obscuration > 0.87, JSON.stringify(sky));
  await step(600);
  s = await read();
  assert.equal(s.phase, "report");
  const report = await call("survey.ui");
  assert.ok(report.entries < 600 && report.targets.some((t) => t.action === "restart"));
  assert.ok(s.distance > 80_000 && s.contacts >= 42 && s.recoveries === 0);
  return s;
}

export async function verify(page) {
  const call = async (id, args = {}) => {
    const reply = await page.evaluate(([id, args]) => window.crystal.invoke(id, args), [id, args]);
    if (!reply.ok) {
      const details = await page.evaluate(() => window.crystal.invoke("game.status", {}));
      assert.fail(JSON.stringify({ id, reply, details }));
    }
    return reply.value;
  };
  await page.setViewportSize({ width: 2560, height: 1440 });
  await call("gpu.sample", { x: 16, y: 16 });
  await verifySound(page);
  assert.equal((await call("audio.status")).state, "suspended");
  const step = (count) => call("game.step", { count });
  const state = () => call("survey.state");
  assert.equal((await state()).phase, "dock");
  const pool = await call("survey.ground", { x: 5272, z: 10872 });
  assert.ok(pool.elevation < 68 && pool.surface === 68 && pool.water === 68);
  const chart = await call("survey.chart");
  assert.equal(chart.length, 6);
  const volumes = await call("volumes.stats");
  assert.ok(volumes.volumes >= 8 && volumes.probes === 1);
  assert.ok((await call("survey.weather", { position: [12804, 1928, -1552] })).rain > 0.8);
  assert.ok((await call("survey.weather", { position: [11712, 132, 12544] })).sand > 0.8);
  const weather = await call("survey.weather");
  assert.equal(weather.rain, 0);
  assert.equal(weather.pending, 0);
  assert.ok(weather.wind > 0 && weather.wind <= 1);
  assert.ok(weather.strike === undefined);
  assert.ok((await call("stage.fog.stats")).volumes > 0);
  await verifyLighting(call, 9);
  const status = await call("survey.stats");
  assert.ok(status.local.valid && status.shadows.feedbackErrors === 0);
  assert.ok(status.visible > 0 && status.occluded >= 0 && status.instances >= status.visible);
  assert.equal(status.geometry.mode, "virtual");
  const { moving } = status;
  assert.equal(moving.filter((item) => item.route === "sampler").length, 3);
  const train = moving.filter((item) => item.route.startsWith("rail-"));
  assert.equal(train.length, 29);
  assert.equal(new Set(train.map((item) => item.route)).size, 25);
  const [a, b, c] = train[0].position;
  const obstructed = await page.evaluate((args) => window.crystal.invoke("survey.jump", args), {
    x: a,
    y: b,
    z: c,
    heading: 0,
  });
  assert.ok(!obstructed.ok, "The locomotive must occupy its current track position");
  const boat = moving.find((item) => item.route === "sampler" && item.part === 0);
  assert.ok(boat?.size[2] > 9);
  const [x, , z] = boat.position;
  const blocked = await page.evaluate(
    ({ x, z }) => window.crystal.invoke("survey.jump", { x, y: 2.5, z, heading: 0 }),
    { x, z },
  );
  assert.ok(!blocked.ok, "Placing a vehicle on the moving launch was permitted");
  assert.equal((await call("stage.graph.stats")).selection.resolution, "native");
  const recorder = await call("replay.start");
  assert.equal(recorder.maxTicks, 36000);
  const final = await complete(page, call);
  const tape = await call("replay.finish");
  assert.ok(tape.endTick > 18_000 && !tape.truncated);
  console.log("PASS HELIOGRAPH · six stations", {
    elapsed: final.elapsed,
    score: final.score,
    end: tape.endTick,
  });
  await page.keyboard.press("t");
  await step(1);
  assert.equal((await state()).phase, "roam");
  const jump = { x: 2048, y: 630, z: 8470, heading: 0.72 };
  const denied = await page.evaluate(
    async (warp) =>
      Promise.all([
        window.crystal.invoke("survey.input", { action: { type: "jump", warp } }),
        window.crystal.invoke("survey.jump", { ...warp, y: 19 }),
        window.crystal.invoke("survey.jump", { ...warp, x: 16500 }),
      ]),
    jump,
  );
  assert.ok(denied.every((r) => !r.ok));
  await call("survey.jump", jump);
  await step(7);
  const placed = await state();
  assert.ok(placed.practice && Math.abs(placed.position[0] - jump.x) < 0.01);
  await page.keyboard.down("w");
  await page.keyboard.down("a");
  await step(71);
  await page.keyboard.up("a");
  await page.keyboard.up("w");
  const flown = await state();
  assert.ok(!flown.director && flown.flight.heading < 0.4 && flown.flight.speed > 20);
  await call("survey.input", { action: { type: "camera" } });
  await step(1);
  assert.equal((await state()).camera, 1);
  assert.ok(!("cockpit" in (await call("survey.stats"))));
  await page.keyboard.press("c");
  await step(1);
  assert.equal((await state()).camera, 2);
  const inside = await call("survey.stats");
  assert.equal(inside.wake.quads, 0);
  assert.ok(inside.cockpit.visible && inside.cockpit.meshes === 10);
  assert.ok(inside.cockpit.bytes > 3e6 && inside.cockpit.triangles > 60000);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("c");
    await step(1);
    const { cockpit } = await call("survey.stats");
    assert.equal(cockpit.visible, i === 2);
    assert.equal(cockpit.bytes, inside.cockpit.bytes);
  }
  await page.keyboard.press("x");
  await step(3);
  assert.equal((await state()).phase, "dock");
  await page.keyboard.press("m");
  await step(4);
  assert.equal((await state()).map, true);
  await verifyChart(page, call);
  await verifyAssignments(page, call);
  await verifyClimate(page, call);
  await verifyTour(page, call);
  await verifyScope(page, call);
  await verifyMotion(page, call);
  const gpu = await call("gpu.inspect");
  assert.deepEqual(gpu.issues, []);
  assert.ok(!gpu.lost);
  assert.equal((await call("game.status")).lastError, "");
  console.log("PASS HELIOGRAPH · full configuration", gpu.frame, "frames");
  await verifyReduced(page, call);
}
async function verifyTour(page, call) {
  const ui = () => call("survey.ui");
  const state = () => call("survey.state");
  const step = (count = 1) => call("game.step", { count });
  const queue = (action) => call("survey.input", { action });
  const all = await call("survey.views");
  assert.equal(all.length, 23);
  assert.ok(all.some((view) => view.id === "narrows"));
  const item = await call("survey.views", { id: "scree", progress: 0.5 });
  assert.equal(item.frame, item.frames / 2);
  assert.ok(item.position[1] > 520);
  const button = (await ui()).targets.find((t) => t.action === "tour");
  assert.ok(button);
  await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
  await step(18);
  assert.equal((await state()).tour.id, "harbour");
  const stats = await call("survey.stats");
  assert.ok(stats.districts.relic.instances > 10);
  assert.equal(stats.observer.hour, 17);
  assert.ok(stats.observer.position[0] < -820 && stats.observer.position[0] > -1700);
  assert.equal(stats.observer.viewProjection.length, 16);
  await page.keyboard.press("Period");
  await step(1);
  assert.equal((await state()).tour.id, "salvage");
  await page.keyboard.press("Space");
  await step(2);
  const here = (await state()).tour;
  assert.equal(here.playing, false);
  await step(30);
  assert.deepEqual((await state()).tour, here);
  await queue({ type: "view", id: "scree", progress: 0.5, playing: false });
  await step();
  const firstWall = (await call("survey.stats")).stones;
  assert.ok(
    firstWall.every((n) => n > 0),
    "Cliff missing on the first frame of the cut",
  );
  await step(7);
  assert.deepEqual((await call("survey.stats")).stones, firstWall);
  await page.keyboard.press("k");
  await page.keyboard.press("[");
  await step(6);
  assert.equal((await ui()).scope.channel, "residency");
  assert.equal((await state()).tour.frame, item.frame);
  const rock = (await call("survey.stats")).observer;
  assert.deepEqual(rock.position, item.position);
  assert.equal(rock.hour, item.hour);
  await page.keyboard.press("k");
  await queue({ type: "view", id: "freight", progress: 0.4 });
  await step(18);
  const train = await call("survey.stats");
  assert.ok(train.districts.rail.instances > 100);
  assert.ok(train.partition.active > 0 && !train.partition.failed);
  await page.keyboard.press("j");
  await step(5);
  const end = await state();
  assert.ok(!end.tour && !end.practice && end.phase === "dock" && end.elapsed === 0);
  assert.equal((await call("survey.stats")).districts.rail.instances, 0);
  console.log("PASS HELIOGRAPH · tour cameras, separated observer and live inspection");
}

async function verifyScope(page, call) {
  const ui = () => call("survey.ui");
  const step = () => call("game.step", { count: 2 });
  async function tap(action) {
    const control = (await ui()).targets.find((x) => x.action === action);
    assert.ok(control, action);
    await page.mouse.click(control.x + control.width * 0.5, control.y + control.height * 0.5);
    await step();
  }
  assert.equal((await call("stage.inspect.stats")).active, false);
  await tap("scope");
  const overview = (await ui()).scope;
  assert.equal(overview.channel, "shaded");
  assert.equal(overview.size.width, 2560);
  assert.ok(overview.vram > 1048576 && overview.ram > 1024);
  assert.equal(overview.texture.capacity, 40);
  assert.equal(overview.shadow.capacity, 96);
  assert.ok(overview.geometry.pages > 0 && overview.geometry.resident > 0);
  const stored = (await call("stage.graph.stats")).selection;
  await tap("next");
  assert.equal((await ui()).scope.channel, "depth");
  assert.equal((await call("stage.inspect.stats")).split, 0.5);
  await tap("divide");
  assert.equal((await call("stage.inspect.stats")).split, 0);
  const revision = (await call("stage.graph.stats")).revision;
  for (const channel of ["normal", "roughness", "fresnel", "indirect", "motion"]) {
    await page.keyboard.press("]");
    await step();
    assert.equal((await ui()).scope.channel, channel);
    assert.equal((await call("stage.graph.stats")).revision, revision);
  }
  for (const channel of ["meshlets", "pages", "residency"]) {
    await call("survey.input", { action: { type: "next" } });
    await step();
    assert.equal((await ui()).scope.channel, channel);
    assert.ok((await call("stage.geometry.stats")).parts.every((p) => p.display === channel));
    assert.equal((await call("stage.inspect.stats")).active, false);
  }
  await tap("previous");
  assert.equal((await ui()).scope.channel, "pages");
  for (const key of ["resolution", "fog", "bloom", "ao", "exposure"]) {
    await tap(key);
    const scope = (await ui()).scope;
    assert.notEqual(scope.selection[key], stored[key]);
    assert.equal(scope.selection[key], (await call("stage.graph.stats")).selection[key]);
    assert.equal(scope.size.width, 1707);
  }
  await page.keyboard.press("k");
  await step();
  assert.ok(!("scope" in (await ui())));
  assert.ok((await call("stage.geometry.stats")).parts.every((p) => p.display === "shaded"));
  const graph = await call("stage.graph.stats");
  assert.equal(graph.selection.resolution, "quality");
  await call("stage.graph.select", { selection: stored, revision: graph.revision });
  await call("stage.inspect.set", { mode: "indirect", split: 0.31, range: 471 });
  await page.keyboard.press("k");
  await step();
  assert.equal((await ui()).scope.channel, "indirect");
  await tap("next");
  await tap("scope");
  const saved = await call("stage.inspect.stats");
  assert.equal(saved.mode, "indirect");
  assert.equal(saved.range, 471);
  assert.equal(saved.split, 0.31);
  await call("stage.inspect.set", { mode: "off" });
  console.log("PASS HELIOGRAPH · 10 live channels, graph controls and restoration");
}
async function verifyMotion(page, call) {
  await call("stage.inspect.set", { mode: "motion", split: 0.5 });
  await page.keyboard.press("k");
  await page.keyboard.press("Enter");
  await call("game.step", { count: 320 });
  await call("game.step", { count: 1 });
  assert.equal((await call("survey.ui")).scope.channel, "motion");
  const before = (await call("gpu.inspect")).frame;
  const shot = await call("game.stepPreview", { count: 1, maxWidth: 960, maxHeight: 540 });
  assert.equal(shot.frame, before + 1);
  assert.equal(shot.frame, (await call("gpu.inspect")).frame);
  assert.equal(shot.tick, (await call("game.status")).tick);
  assert.equal(shot.width, 960);
  assert.equal(shot.height, 540);
  const blue = await page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const ctx = new OffscreenCanvas(1, 1).getContext("2d");
    ctx.drawImage(bitmap, -750, -345);
    bitmap.close();
    return ctx.getImageData(0, 0, 1, 1).data[2];
  }, shot.data);
  assert.ok(blue > 60, `Expected moving water in the motion channel, got ${blue}`);
  console.log("PASS HELIOGRAPH · motion survives a single agent presentation");
}

async function verifyReduced(page, call) {
  const url = new URL(page.url());
  url.search =
    "?paused&bounce=off&reflections=sky&rain=off&aurora=off&lightning=off&geometry=classic";
  await page.goto(url.href, { waitUntil: "networkidle" });
  await page.waitForFunction(
    () => document.documentElement.dataset.ready === "true" && window.crystal,
  );
  await call("survey.input", { action: { type: "sun", preset: "night" } });
  await call("survey.input", { action: { type: "weather", preset: "rain" } });
  await call("game.step", { count: 180 });
  await call("gpu.sample", { x: 10, y: 10 });
  const stats = await call("survey.stats");
  assert.ok(!("local" in stats) && !("irradiance" in stats));
  assert.ok(!("rain" in stats.weather) && !("aurora" in stats.weather));
  assert.ok(!("upper" in (await call("stage.sky.stats"))));
  assert.equal((await call("stage.sky.stats")).hasLayer, false);
  const weather = await call("survey.weather");
  assert.equal(weather.rain, 1);
  assert.equal(weather.hour, 0);
  await page.keyboard.press("k");
  await page.keyboard.press("[");
  await call("game.step", { count: 2 });
  const { scope } = await call("survey.ui");
  assert.equal(scope.count, 7);
  assert.equal(scope.channel, "motion");
  assert.equal(scope.geometry.pages, 0);
  console.log("PASS HELIOGRAPH · reduced rendering configuration");
  await page.keyboard.press("k");
  await call("game.step", { count: 1 });
  await verifyPad(page, call);
  await verifyHudRestore(page, call);
}

async function verifyPad(page, call) {
  async function press(button) {
    await page.evaluate((n) => {
      const pad = {
        index: 0,
        axes: [],
        buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === n })),
      };
      Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
    }, button);
    await call("game.step", { count: 3 });
    return call("survey.state");
  }
  try {
    assert.equal((await press(15)).phase, "roam");
    assert.ok((await press(8)).map);
    assert.equal((await press(5)).journal.page, 1);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal((await press(0)).journal.selected, -1);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    assert.equal((await press(5)).journal.page, 1);
    const selected = await press(1);
    assert.equal(selected.journal.selected, 5);
    assert.ok(!selected.map && selected.director && !selected.axes.boost);
    assert.ok((await press(8)).map);
    await press(-1);
    assert.ok(!(await press(8)).map);
    assert.ok((await press(1)).axes.boost);
    assert.ok(!(await press(-1)).axes.boost);
    assert.equal((await press(14)).phase, "dock");
  } finally {
    await page.evaluate(() => {
      delete navigator.getGamepads;
    });
  }
}

async function verifyHudRestore(page, call) {
  const ui = () => call("survey.ui");
  const step = () => call("game.step", { count: 1 });
  await page.keyboard.press("j");
  await step();
  await page.keyboard.press("h");
  await step();
  assert.ok((await call("survey.state")).tour);
  assert.equal((await ui()).sprites, 0, "Hidden desktop tour must keep clean frames");
  await page.keyboard.press("j");
  await step();
  const client = await page.context().newCDPSession(page);
  try {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    const button = (await ui()).targets.find((t) => t.action === "launch");
    assert.ok(button);
    const point = { x: button.x + button.width / 2, y: button.y + button.height / 2 };
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await step();
    assert.ok((await ui()).targets.some((t) => t.action === "scan"));
    await page.keyboard.press("h");
    await step();
    const { targets, sprites } = await ui();
    assert.deepEqual(
      targets.map((t) => t.action),
      ["pause"],
    );
    assert.ok(sprites > 0, "Hidden touch HUD left an invisible pause target");
  } finally {
    await client.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await client.detach();
  }
}

async function verifyClimate(page, call) {
  const step = (count) => call("game.step", { count });
  await page.keyboard.press("x");
  await step(3);
  const { targets } = await call("survey.ui");
  for (const action of ["sun", "weather"]) {
    const t = targets.find((t) => t.action === action);
    assert.ok(t, action);
    await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
    await step(1);
  }
  await step(180);
  const report = () => call("survey.weather");
  assert.equal((await report()).hour, 18);
  assert.equal((await report()).weather, "clear");
  await page.keyboard.press("n");
  await call("survey.input", { action: { type: "weather", preset: "rain" } });
  await step(180);
  const atNight = await report();
  assert.equal(atNight.hour, 0);
  assert.equal(atNight.rain, 1);
  assert.equal(atNight.strike, undefined);
  const stats = await call("survey.stats");
  assert.equal(stats.weather.rain.active, true);
  assert.ok(stats.weather.aurora.updates > 0);
  assert.ok((await call("stage.sky.stats")).upper > 0);
  const frame = await call("stage.aurora.stats");
  await call("stage.aurora.set", { steps: 32, speed: 0 });
  await call("gpu.sample", { x: 4, y: 4 });
  const adjusted = await call("stage.aurora.stats");
  assert.equal(adjusted.steps, 32);
  assert.ok(adjusted.updates > frame.updates, "A paused adjustment must redraw the aurora");
  assert.equal((await call("stage.sky.stats")).hasLayer, true);
  await call("stage.aurora.set", { steps: frame.steps, speed: frame.speed });
  await page.keyboard.press("x");
  await step(4);
  assert.equal((await report()).weather, "local");
  console.log("PASS HELIOGRAPH · time and weather");
}
async function verifyChart(page, call) {
  const step = () => call("game.step", { count: 2 });
  const read = () => call("survey.ui");
  const state = () => call("survey.state");
  const { chart, targets, sprites } = await read();
  assert.ok(chart?.range === 32000 && sprites >= 100, "Missing terrain flight chart");
  assert.ok(chart.width > 1000 && chart.x > 0 && chart.y > 0);
  const click = async (t, x = 0.5, y = 0.5) => {
    await page.mouse.click(t.x + x * t.width, t.y + y * t.height);
    await step();
  };
  const button = (action) => click(targets.find((t) => t.action === action));
  await click(chart, 0.375, 0.25);
  const s = await state();
  assert.ok(
    s.marker && Math.hypot(s.marker.x + 4000, s.marker.z + 8000) < 32,
    JSON.stringify(s.marker),
  );
  await button("zoomIn");
  const middle = (await read()).chart;
  assert.equal(middle.range, 16000);
  assert.ok(Math.abs(middle.startX + 12000) < 32);
  await page.mouse.wheel(0, -80);
  await step();
  assert.equal((await read()).chart.range, 8000);
  await button("home");
  assert.equal((await state()).marker, undefined);
  await button("map");
  assert.equal((await state()).map, false);
  assert.equal((await read()).chart, undefined);
}
async function verifyAssignments(page, call) {
  const status = () => call("survey.state");
  const tick = async (count) => {
    while (count > 0) {
      const n = Math.min(600, count);
      await call("game.step", { count: n });
      count -= n;
    }
  };
  const ui = () => call("survey.ui");
  const click = async (key) => {
    const t = (await ui()).targets.find((t) => t.action === key);
    assert.ok(t, key);
    await page.mouse.click(t.x + t.width * 0.5, t.y + t.height * 0.5);
    await tick(1);
  };
  const trials = await call("survey.trials");
  assert.deepEqual(
    trials.map((t) => t.id),
    ["leviathan", "windgate", "eastport", "beacon", "transect", "spillway", "convoy", "prism"],
  );
  await click("map");
  await click("roam");
  await click("beacon");
  assert.equal((await status()).phase, "roam");
  assert.equal((await ui()).fix.code, "F04");
  await tick(1328);
  assert.ok((await status()).locked);
  await page.keyboard.down("Space");
  await tick(95);
  assert.ok((await call("survey.stats")).wake.scan > 0);
  await tick(100);
  await page.keyboard.up("Space");
  assert.deepEqual((await status()).journal.seals, [
    false,
    false,
    false,
    true,
    false,
    false,
    false,
    false,
  ]);
  await page.keyboard.press("3");
  await tick(2720);
  const s = await status();
  assert.equal(s.journal.stage, "hold");
  assert.ok(!s.flight.crashed);
  await page.keyboard.down("q");
  await tick(330);
  await page.keyboard.up("q");
  const landed = await status();
  assert.ok(landed.flight.grounded);
  assert.deepEqual(landed.journal.seals, [false, false, true, true, false, false, false, false]);
  await click("map");
  await click("windgate");
  await tick(2904);
  await page.keyboard.down("Shift");
  await tick(274);
  await page.keyboard.up("Shift");
  assert.deepEqual((await status()).journal.seals, [
    false,
    true,
    true,
    true,
    false,
    false,
    false,
    false,
  ]);
  await tick(157);
  await page.keyboard.press("1");
  await tick(2482);
  assert.equal((await status()).journal.stage, "hold");
  await page.keyboard.down("Space");
  await tick(838);
  await page.keyboard.up("Space");
  const result = await status();
  assert.deepEqual(result.journal.seals, [true, true, true, true, false, false, false, false]);
  assert.equal(result.practice, false);
  assert.equal(result.recoveries, 0);
  console.log("PASS HELIOGRAPH · airspace assignments", result.journal.seals);
  await verifyFieldwork(page, { tick, click, status, ui, call });
}

async function verifyFieldwork(page, { tick, click, status, ui, call }) {
  const hold = async (key, count) => {
    await page.keyboard.down(key);
    await tick(count);
    await page.keyboard.up(key);
  };
  const wait = async (id) => {
    for (let n = 0; n < 15; n++) {
      await tick(526);
      const { journal, flight, field, position } = await status();
      assert.ok(!flight.crashed, JSON.stringify({ id, position }));
      if (journal.stage === "hold") {
        assert.equal(field?.id, id);
        return field;
      }
    }
    assert.fail(`No pilot handover at ${id}`);
  };
  await click("map");
  await click("jobs");
  const available = async () => (await ui()).targets.map((x) => x.action);
  assert.ok((await available()).includes("transect"));
  assert.ok(!(await available()).includes("windgate"));
  await page.keyboard.press("z");
  await tick(1);
  assert.ok((await available()).includes("windgate"));
  await page.keyboard.press("z");
  await tick(1);
  await click("transect");
  assert.equal((await wait("transect")).cue, "boost");
  await hold("Shift", 307);
  assert.ok((await status()).journal.seals[4]);
  await page.keyboard.press("6");
  assert.equal((await wait("spillway")).cue, "thrust");
  await hold("w", 489);
  assert.equal((await status()).field.cue, "brake");
  await hold("s", 198);
  assert.ok((await status()).journal.seals[5]);
  await call("survey.input", { action: { type: "track", site: "convoy" } });
  let field = await wait("convoy");
  for (let i = 0; field.cue !== "scan" && i < 4; i++) {
    await hold(field.turn > 0 ? "d" : "a", Math.max(1, Math.round(Math.abs(field.turn) / 0.033)));
    await tick(2);
    field = (await status()).field;
  }
  assert.equal(field.cue, "scan");
  await hold("Space", 111);
  assert.ok((await status()).journal.seals[6]);
  await page.keyboard.press("8");
  assert.equal((await wait("prism")).cue, "scan");
  for (const height of [149, 95, 41]) {
    const { field } = await status();
    assert.equal(field.cue, "scan");
    assert.equal(field.level, height);
    await hold("Space", 49);
    await tick(1);
    if (height === 41) break;
    assert.equal((await status()).field.cue, "descend");
    await hold("q", 90);
    assert.equal((await status()).field.cue, "level");
    await tick(62);
  }
  const result = await status();
  assert.deepEqual(result.journal.seals, Array(8).fill(true));
  assert.equal(result.recoveries, 0);
  assert.ok(!result.practice && !result.flight.crashed && !result.field);
  console.log("PASS HELIOGRAPH · eight assignments in one continuous flight", result.journal.seals);
}
