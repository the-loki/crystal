import assert from "node:assert/strict";
import { verifyLighting } from "../../scenery/test/lighting.mjs";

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
    assert.ok(reply.ok, JSON.stringify(reply));
    return reply.value;
  };
  await page.setViewportSize({ width: 2560, height: 1440 });
  await call("gpu.sample", { x: 16, y: 16 });
  const step = (count) => call("game.step", { count });
  const state = () => call("survey.state");
  assert.equal((await state()).phase, "dock");
  const chart = await call("survey.chart");
  assert.equal(chart.length, 6);
  await verifyLighting(call, 9);
  const status = await call("survey.stats");
  assert.ok(status.local.valid && status.shadows.feedbackErrors === 0);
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
  await page.keyboard.press("v");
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
  await page.keyboard.press("c");
  await step(1);
  assert.equal((await state()).camera, 2);
  assert.equal((await call("survey.stats")).wake.quads, 0);
  await page.keyboard.press("x");
  await step(3);
  assert.equal((await state()).phase, "dock");
  await page.keyboard.press("m");
  await step(4);
  assert.equal((await state()).map, true);
  await verifyChart(page, call);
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
