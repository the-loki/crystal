import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { call, session } from "./agent-session.mjs";
import { scenes } from "./examples.mjs";

const size = (value) => Buffer.byteLength(JSON.stringify(value));
const root = fileURLToPath(new URL("../", import.meta.url));

function client({ send }) {
  let sequence = 0;
  return async (tool, args, error) => {
    const reply = await send(call(++sequence, tool, args));
    const result = reply.structuredContent;
    const label = `${tool} ${args.id ?? args.query ?? ""}`;
    assert.equal(reply.isError, !result.ok, label);
    assert.equal(result.ok, !error, `${label} ${result.error?.code ?? ""}`);
    if (error) assert.equal(result.error.code, error, label);
    return result.value;
  };
}

async function measure(ask, bytes) {
  const start = bytes();
  const page = await ask("search", { query: "game.status", limit: 1 });
  const searchBytes = bytes() - start;
  const id = page.items[0].id;
  assert.equal(id, "game.status");
  const { revision } = await ask("describe", { id });
  const describeBytes = bytes() - start - searchBytes;
  const first = await ask("invoke", { id, revision });
  const firstBytes = bytes() - start;
  const invokeBytes = firstBytes - searchBytes - describeBytes;
  const again = await ask("invoke", { id, revision });
  assert.deepEqual(first, again);
  assert.equal(first.tick, 0);
  assert.equal(first.paused, true);
  const repeatBytes = bytes() - start - firstBytes;
  const previous = bytes();
  await ask("search", {});
  return {
    firstPageBytes: bytes() - previous,
    searchBytes,
    describeBytes,
    invokeBytes,
    firstBytes,
    repeatBytes,
  };
}

async function discover(ask, query) {
  const entries = new Map();
  let discovered = 0;
  let cursor, revision;
  do {
    const result = await ask("search", { limit: 3, cursor, query });
    revision ??= result.revision;
    assert.equal(result.revision, revision);
    assert.ok(result.items.length > 0 && result.items.length <= 3);
    discovered += result.items.length;
    for (const item of result.items) {
      const { id } = item;
      assert.ok(!entries.has(id), `Duplicate operation ${id}`);
      const detail = await ask("describe", { id });
      const { input, ...summary } = detail;
      assert.deepEqual(summary, { ...item, revision });
      assert.equal(input.type, "object", id);
      assert.equal(input.additionalProperties, false, id);
      entries.set(id, detail);
    }
    cursor = result.nextCursor;
  } while (cursor);
  return { entries, discovered };
}

async function restricted(ask, entries, flags, query) {
  const { entries: visible } = await discover(ask, query);
  const allowed = [...entries].filter(([, op]) =>
    [op.permission, ...(op.requires ?? [])].every(
      (grant) => grant === "read" || flags.includes(`--${grant}`),
    ),
  );
  assert.deepEqual([...visible], allowed);
  for (const id of entries.keys()) {
    if (visible.has(id)) continue;
    await ask("describe", { id }, "NOT_FOUND");
    await ask("invoke", { id }, "NOT_FOUND");
  }
  return visible;
}

function actions(ask, entries, exercised) {
  function invoke(permission) {
    return async (id, args = {}) => {
      const detail = entries.get(id);
      assert.equal(detail?.permission, permission, `Missing or misclassified ${id}`);
      const value = await ask("invoke", { id, args, revision: detail.revision });
      exercised.add(id);
      return value;
    };
  }
  return { read: invoke("read"), write: invoke("write"), debug: invoke("debug") };
}

async function record(name, { write, read }) {
  const header = await write("replay.start");
  assert.match(header.scene, new RegExp(`^${name}/v[1-9][0-9]*$`));
  assert.equal((await write("game.step", { count: 2 })).tick, 2);
  let state;
  switch (name) {
    case "heliograph":
      state = "survey.state";
      await write("survey.input", { action: { type: "launch" } });
      break;
    case "veilward":
      state = "ward.state";
      await write("ward.input", { action: { type: "start" } });
      break;
    case "saltline":
      state = "race.state";
      await write("race.drive", { gas: 1, brake: 0, left: 0, handbrake: false, boost: false });
      break;
    case "tidelight":
      state = "tide.status";
      await write("tide.aim", { x: 355, y: 140 });
      break;
    case "pinball":
      state = "pinball.state";
      await write("pinball.input", { key: "launch", down: true });
      break;
    case "momiji":
      state = "garden.state";
      await write("garden.focus", { site: 1 });
      await write("garden.occlusion", { enabled: true });
      break;
    default:
      throw Error(`Missing scene acceptance case for ${name}`);
  }
  assert.equal((await write("game.step", { count: 14 })).tick, 16);
  const tape = await write("replay.finish");
  assert.equal(tape.scene, header.scene);
  assert.equal(tape.endTick, 16);
  assert.deepEqual(
    tape.events.map((row) => row.tick),
    [3],
  );
  return { tape, state, value: await read(state) };
}

async function replay({ tape, state, value }, { write, read }, ask) {
  const bad = { ...tape, events: [{ tick: 1, inputs: [{ type: "not-approved" }] }] };
  await ask("invoke", { id: "replay.play", args: { tape: bad } }, "INVALID_ARGUMENT");
  assert.equal((await read("game.status")).tick, 0);
  const end = await write("replay.play", { tape });
  assert.equal(end.tick, 16);
  assert.equal(end.paused, true);
  assert.deepEqual(await read(state), value);
}

async function follow(name, { tape, state, value }, tools) {
  return session(name, ["--write"], async (rpc) => {
    assert.deepEqual(rpc.tools, tools);
    const ask = client(rpc);
    const { revision } = await ask("describe", { id: "replay.play" });
    const invoke = (id, args = {}) => ask("invoke", { id, args, revision });
    const start = await invoke("replay.play", { tape, mode: "load" });
    assert.ok(start.paused && start.tick === 0);
    assert.deepEqual(start.replay, { active: true, endTick: tape.endTick });
    const [action, args] = {
      heliograph: ["survey.input", { action: { type: "camera" } }],
      veilward: ["ward.input", { action: { type: "jump" } }],
      saltline: ["race.control", { action: "recover" }],
      pinball: ["pinball.input", { key: "left", down: true }],
      momiji: ["garden.reset", {}],
      tidelight: ["tide.dash", {}],
    }[name];
    const live = await invoke(action, args);
    assert.equal(live.queued, false);
    const step = await invoke("game.step", { count: 2 });
    assert.ok(step.paused && step.tick === 2 && step.replay.active);
    let clock = await invoke("game.resume");
    assert.equal(clock.paused, false);
    for (let i = 0; i < 100 && !clock.paused; i++) {
      await delay(40);
      clock = await invoke("game.status");
    }
    assert.ok(clock.paused && !clock.replay.active && !clock.pending && !clock.lastError);
    assert.equal(clock.tick, tape.endTick);
    assert.deepEqual(await invoke(state), value);
    return clock.tick;
  });
}

async function landscape({ read, write, debug }) {
  const grid = await read("terrain.stats");
  const ring = await debug("terrain.ring", { level: grid.levels - 1 });
  assert.ok(ring.span >= 32000 && ring.spacing === grid.spacing * 2 ** (grid.levels - 1));
  assert.ok((await write("terrain.refresh")).scheduled);
  for (const name of ["terrain.shadows", "terrain.pit"]) {
    const before = await read(`${name}.stats`);
    const {
      origin: [x, z],
      span,
    } = await debug(`${name}.tile`, { index: 0 });
    assert.ok(span > 0 && before.vram > 0);
    assert.ok((await write(`${name}.refresh`, { bounds: [x, z, x + 1, z + 1] })).dirty >= 1);
  }
  const { maxLevel } = await read("terrain.relief.stats");
  const query = { uv: [0.25, 0.25], level: maxLevel };
  const { requested } = await debug("terrain.relief.probe", query);
  await write("terrain.relief.request", { ids: [requested] });
  await write("terrain.relief.retry");
  assert.equal((await write("terrain.relief.settle")).failed, 0);
  assert.equal((await debug("terrain.relief.probe", query)).id, requested);
  assert.equal((await write("terrain.relief.invalidate")).resident, 1);
  assert.equal((await read("partition.stats")).total, 1024);
  assert.equal((await debug("partition.list", { limit: 5 })).items.length, 5);
  const { position } = await read("survey.state");
  assert.equal((await read("stage.shadows.stats")).feedbackErrors, 0);
  assert.ok((await read("stage.shadows.probe", { position })).inside);
  assert.equal((await write("stage.shadows.budget", { maxWrites: 8 })).maxWrites, 8);
  assert.ok((await write("stage.shadows.invalidate")).scheduled);
  assert.ok((await read("stage.clouds.stats")).valid);
  assert.equal((await write("stage.clouds.set", { steps: 28 })).steps, 28);
  await cloudTransmission({ read, write });
  assert.equal((await read("stage.inspect.stats")).active, false);
  const lens = await write("stage.inspect.set", { mode: "normal", split: 0.31 });
  assert.ok(lens.active && lens.split === 0.31);
  await write("stage.inspect.set", { mode: "off", split: 0.5 });
  const arcs = await read("stage.aurora.stats");
  assert.ok(arcs.vram > 0);
  assert.equal((await write("stage.aurora.set", { speed: 0.52, steps: 32 })).steps, 32);
  await write("stage.aurora.set", { speed: arcs.speed, steps: arcs.steps });
}

async function cloudTransmission({ read, write }) {
  assert.ok((await read("stage.clouds.shadow.stats")).ready);
  assert.equal((await write("stage.clouds.shadow.set", { strength: 0.55 })).strength, 0.55);
}

async function localCapture({ read, write, debug }) {
  assert.ok((await read("stage.local.stats")).valid);
  assert.equal((await debug("stage.local.sample", { face: 3, x: 8, y: 8 })).rgba.length, 4);
  assert.equal((await write("stage.local.configure", { strength: 0.8 })).strength, 0.8);
  assert.ok((await write("stage.local.invalidate")).scheduled);
}

async function play(name, { write, read, debug }) {
  const step = (count = 1) => write("game.step", { count });
  if (name === "heliograph") {
    const tools = { read, write, debug };
    assert.equal((await read("survey.state")).phase, "flight");
    assert.equal((await read("survey.chart")).length, 6);
    assert.equal((await read("survey.trials")).length, 8);
    const views = await read("survey.views");
    assert.equal(views.length, 23);
    assert.ok(views.some((v) => v.id === "narrows"));
    const lens = await read("survey.views", { id: "scree", progress: 0.5 });
    assert.equal(lens.frame, lens.frames / 2);
    assert.ok((await read("survey.ui")).sprites > 0);
    const sound = await read("survey.sound");
    assert.equal(sound.denied, 0);
    assert.ok(Array.isArray(sound.layers) && sound.bytes >= 0 && sound.clips >= 0);
    const sky = await read("survey.weather");
    assert.ok(sky.volumes > 0);
    const zones = await read("volumes.stats");
    assert.equal(zones.probes, 1);
    assert.equal((await debug("volumes.list")).items.length, zones.volumes);
    const position = [11712, 132, 12544];
    assert.ok((await debug("volumes.sample", { position })).total > 0);
    assert.ok((await read("survey.weather", { position })).sand > 0.8);
    await landscape(tools);
    await localCapture(tools);
    const at = { x: 2048, z: 8470 };
    const { surface } = await read("survey.ground", at);
    await debug("survey.jump", { ...at, y: surface + 128, heading: 0.1 });
    await step(4);
    assert.ok((await read("survey.state")).practice);
    assert.ok((await debug("survey.stats")).map.triangles > 0);
    await stage(tools);
    await write("survey.input", { action: { type: "restart" } });
    await step();
    await write("survey.input", { action: { type: "track", site: "convoy" } });
    await step(4);
    const job = await read("survey.state");
    assert.equal(job.journal.selected, 6);
    assert.equal(job.phase, "roam");
    assert.ok(job.journal.subject);
  } else if (name === "veilward") {
    const { hero, phase } = await read("ward.state");
    assert.equal(phase, "play");
    const { id } = await read("ward.foe", { slot: 0 });
    const [player, guard] = await read("ability.state", { entities: [hero.id, id] });
    assert.equal(player.value.resources.health, 100);
    assert.ok(guard.value.skills.includes("strike"));
    const skill = { entity: hero.id, skill: "jump" };
    assert.ok((await debug("ability.explain", skill)).ready);
    assert.ok((await write("ability.use", skill)).queued);
    await step(20);
    assert.ok((await read("ward.state")).hero.y > 1);
    await write("ward.input", { action: { type: "move", left: 0, forward: 1 } });
    await step(185);
    assert.equal((await read("ward.state")).stage, "court");
    const threats = await debug("ward.threats");
    assert.ok(Array.isArray(threats.warnings));
    assert.ok((await debug("ward.stats")).visible > 0);
    await stage({ read, write, debug });
  } else if (name === "saltline") {
    assert.equal((await read("race.state")).phase, "countdown");
    await write("race.control", { action: "camera" });
    await write("race.look", { yaw: 0.14, pitch: 0.08 });
    await step(343);
    const run = await read("race.state");
    assert.equal(run.phase, "race");
    assert.ok(run.player.speed > 12 && run.camera === 1);
    assert.equal((await debug("race.car", { index: 0 })).telemetry.wheels.length, 4);
    assert.ok((await debug("race.stats")).visible > 0);
    await localCapture({ read, write, debug });
    await cloudTransmission({ read, write });
    await stage({ read, write, debug });
  } else if (name === "pinball") {
    assert.ok((await read("pinball.state")).power > 0);
    await write("pinball.input", { key: "launch", down: false });
    await step(18);
    assert.equal((await read("pinball.state")).phase, "playing");
  } else if (name === "tidelight") {
    await step(66);
    assert.equal((await read("tide.status")).collected, 1);
    await write("tide.swim", { x: 1, y: 0 });
    await write("tide.dash");
    await step();
    const { player } = await read("tide.status");
    assert.ok(!player.following && player.cooldown > 0);
    await write("tide.pause");
    await step();
    assert.equal((await read("tide.status")).mode, "paused");
    await write("tide.restart");
    await step();
    assert.equal((await read("tide.status")).collected, 0);
  } else {
    const state = () => read("garden.state");
    assert.equal((await state()).selected, 1);
    assert.ok((await state()).occlusion);
    await write("garden.hold", { active: true });
    await write("garden.orbit", { yaw: 0.2, pitch: 0, zoom: 0 });
    await write("garden.lanterns", { strength: 2 });
    await write("garden.photo");
    await write("garden.time");
    await step(27);
    const view = await state();
    assert.ok(view.photo && view.night && view.held);
    assert.equal(view.yaw, 0.2);
    assert.equal(view.strength, 2);
    await write("garden.hold", { active: false });
    await step();
    assert.ok((await state()).lit[1]);
    assert.ok((await debug("garden.stats")).visible > 0);
    assert.equal((await debug("garden.pages")).tiles.failed, 0);
    assert.equal((await write("garden.refresh")).scheduled, true);
    await write("garden.overview");
    await step();
    assert.equal((await state()).selected, -1);
    await write("garden.reset");
    await weather({ read, write, debug });
    await step();
    assert.deepEqual((await state()).lit, [false, false, false]);
  }
}

async function weather({ read, write, debug }) {
  const { volumes } = await read("volumes.stats");
  assert.equal((await debug("volumes.list")).items.length, volumes);
  assert.ok((await debug("volumes.sample", { position: [-5, 0.65, -0.1] })).total > 0);
  const { revision } = await read("garden.graph.stats");
  const selection = { fog: "volume", exposure: "auto" };
  const preview = await debug("garden.graph.preview", { selection });
  assert.ok(preview.passes.includes("Volumetric fog"));
  await write("garden.graph.select", { selection, revision });
  await write("garden.fog.set", { mode: "volume", slices: 32 });
  await write("game.step", { count: 1 });
  assert.equal((await read("garden.fog.stats")).slices, 32);
  const cell = await debug("garden.fog.sample", { x: 0, y: 0, z: 12 });
  assert.ok(cell.transmittance > 0 && cell.transmittance < 1);
  assert.ok((await read("garden.exposure.stats")).enabled);
  const exposure = await debug("garden.exposure.histogram");
  assert.equal(
    exposure.histogram.reduce((n, v) => n + v, 0),
    exposure.samples,
  );
  assert.ok((await write("garden.exposure.lock", { locked: true })).locked);
  await write("garden.exposure.reset");
}

async function indirectLight({ read, write, debug }) {
  const grade = await read("stage.grade.stats");
  assert.equal((await write("stage.grade.set", { kelvin: 5500 })).kelvin, 5500);
  assert.deepEqual(await write("stage.grade.reset"), grade);
  const { cells } = await read("stage.irradiance.stats");
  const { ids, total } = await read("stage.irradiance.sources");
  assert.equal((await read("jobs.stats")).completed, total);
  assert.deepEqual((await debug("jobs.list")).items, []);
  assert.equal(cells.length, total);
  const { id, min, max, fade } = cells[0];
  assert.ok(ids.includes(id));
  const point = min.map((x, i) => (x + max[i]) / 2);
  const sample = async () =>
    (await debug("stage.irradiance.sample", { point, normal: [0, 1, 0] })).irradiance;
  assert.ok((await sample()).some((x) => x > 0));
  await write("stage.irradiance.configure", { intensity: 0 });
  assert.deepEqual(await sample(), [0, 0, 0]);
  await write("stage.irradiance.configure");
  assert.ok((await write("stage.irradiance.unload", { id })).removed);
  assert.equal((await write("stage.irradiance.load", { id, fade })).cells.length, total);
}

async function stage({ read, write, debug }) {
  await indirectLight({ read, write, debug });
  const geometry = await read("stage.geometry.stats");
  assert.ok(geometry.parts.length > 0 && geometry.io.errors === 0);
  assert.ok((await debug("stage.geometry.page", { part: 0, id: 0 })).resident);
  await write("stage.geometry.set", { display: "pages", errorPixels: 2.3, shadowErrorPixels: 2 });
  await write("game.step", { count: 1 });
  await write("stage.geometry.settle");
  assert.equal((await read("stage.geometry.stats")).parts[0].display, "pages");
  await write("stage.geometry.set", { display: "shaded", errorPixels: 2 });
  await write("stage.geometry.retry");
  await write("stage.geometry.trim");
  const { revision } = await read("stage.graph.stats");
  const selection = { exposure: "auto", fog: "volume", resolution: "quality" };
  assert.ok((await debug("stage.graph.preview", { selection })).passes.includes("TSR"));
  await write("stage.graph.select", { selection, revision });
  await write("stage.fog.set", { mode: "volume", slices: 24 });
  await write("stage.sky.set", { clouds: false });
  await write("stage.lights.set", {
    lights: [
      { type: "point", position: [0, 2, 0], intensity: 4, color: [1, 0.25, 0.35], radius: 5 },
    ],
  });
  await write("stage.ao.set", { radius: 0.5 });
  await write("stage.motion.set", { mode: "half", shutter: 0.27 });
  await write("stage.reflections.set", { mode: "half", steps: 24 });
  await write("stage.probe.configure", { intensity: 1.4 });
  await write("stage.probe.invalidate");
  await write("game.step", { count: 1 });
  assert.equal((await read("stage.lights.list")).total, 1);
  await debug("stage.lights.grid");
  assert.ok((await read("stage.sky.stats")).valid);
  assert.ok((await read("stage.probe.stats")).valid);
  assert.ok((await read("stage.ao.stats")).valid);
  assert.ok((await read("stage.tsr.stats")).valid);
  assert.equal((await read("stage.fog.stats")).slices, 24);
  assert.ok((await read("stage.reflections.stats")).valid);
  assert.ok((await read("stage.exposure.stats")).enabled);
  const xy = { x: 13, y: 16 };
  await debug("stage.ao.sample", xy);
  await debug("stage.tsr.sample", xy);
  await debug("stage.reflections.sample", xy);
  await write("game.step", { count: 1 });
  const motion = await read("stage.motion.stats");
  assert.ok(motion.valid);
  assert.equal(motion.settings.shutter, 0.27);
  await debug("stage.motion.sample", xy);
  await debug("stage.sky.sample", xy);
  await debug("stage.probe.sample", { map: "specular", ...xy });
  await debug("stage.fog.sample", { x: 1, y: 1, z: 6 });
  assert.ok((await debug("stage.exposure.histogram")).samples);
  assert.ok((await write("stage.exposure.lock", { locked: true })).locked);
  await write("stage.exposure.reset");
  assert.ok(!(await write("stage.tsr.reset")).valid);
}

async function sound({ read, write }) {
  const initial = await read("audio.status");
  assert.equal(initial.state, "locked");
  assert.ok(initial.bytes > 0 && initial.clips.length > 0);
  await write("audio.mix", { group: "fx", volume: 0.7 });
  const result = await write("audio.play", { clip: initial.clips[0].id, group: "fx", pan: 0 });
  assert.equal(result.played, false);
  assert.equal((await write("audio.move", { id: 1, to: 0.5 })).moved, false);
  assert.equal((await write("audio.modulate", { id: 1, rate: 1.1 })).updated, false);
  assert.equal((await write("audio.listener", { position: [0, 0, 0] })).updated, false);
  assert.equal((await write("audio.stop", { id: 1 })).stopped, false);
  const final = await read("audio.status");
  assert.equal(final.groups.fx, 0.7);
  assert.equal(final.state, "locked");
  assert.equal(final.active, 0);
}

async function diagnostics({ read, write, debug }, mode) {
  const { entities } = await read("world.entities", { limit: 1 });
  assert.equal(entities.length, 1);
  assert.ok((await read("resources.status")).vram.used > 0);
  assert.ok((await debug("resources.list", { limit: 1 })).items[0].label);
  const sample = await debug("gpu.sample", { x: 0, y: 0 });
  assert.equal(sample.rgba.length, 4);
  const image = await debug("gpu.preview", { maxWidth: 64, maxHeight: 64 });
  assert.equal(image.mimeType, "image/png");
  assert.ok(image.width <= 64 && image.height <= 64);
  const gpu = await debug("gpu.inspect");
  assert.deepEqual(gpu.issues, []);
  assert.equal(gpu.lost, false);
  const { items } = await debug("trace.frames");
  const step = items.find((row) => row.tick === 16 && row.source === "step");
  assert.ok(step);
  const frame = await debug("trace.frame", { sequence: step.sequence });
  assert.ok(frame.systems.length && frame.draws.length);
  if (mode === "available") {
    assert.equal(frame.summary.gpu.status, "ready");
    assert.ok(frame.gpuPasses.some((p) => p.name === "2d sprites" && typeof p.ms === "number"));
  } else {
    assert.equal(mode, "unsupported");
    assert.equal(frame.summary.gpu.status, mode);
  }
  assert.equal((await debug("trace.configure", { enabled: false })).enabled, false);
  assert.ok(
    (await debug("debug.history")).some((row) => row.id === "gpu.inspect" && row.code === "OK"),
  );
  assert.equal((await read("game.status")).tick, 16);
  const next = await write("game.stepPreview", { count: 2, maxWidth: 96, maxHeight: 72 });
  assert.ok(
    next.mimeType === "image/png" && next.tick === 18 && next.width <= 96 && next.height <= 72,
  );
  assert.equal((await debug("gpu.inspect")).frame, next.frame);
  assert.equal((await write("resources.trim")).errors, 0);
  return frame.gpuPasses.length;
}

async function audit(name, manifest, shared) {
  const exercised = new Set();
  const full = await session(name, ["--debug", "--write", "--gpu-timing"], async (rpc) => {
    const ask = client(rpc);
    const costs = await measure(ask, rpc.bytes);
    const { entries, discovered } = await discover(ask);
    // Each scene supplies its own input union for replay.play.
    for (const { revision: _revision, ...contract } of entries.values()) {
      if (contract.id === "replay.play") continue;
      if (shared.has(contract.id)) assert.deepEqual(contract, shared.get(contract.id), contract.id);
      else shared.set(contract.id, contract);
    }
    const api = actions(ask, entries, exercised);
    await ask("invoke", { id: "game.step", revision: 0 }, "STALE_REVISION");
    await ask("invoke", { id: "game.step", args: { count: 0 } }, "INVALID_ARGUMENT");
    const mode = await api.debug("trace.configure", { enabled: true, gpu: true });
    const recording = await record(name, api);
    const gpuPasses = await diagnostics(api, mode.gpu);
    await sound(api);
    await play(name, api);
    assert.equal((await api.write("game.resume")).paused, false);
    assert.equal((await api.write("game.pause")).paused, true);
    if (manifest) assert.deepEqual(rpc.tools, manifest);
    return { tools: rpc.tools, entries, discovered, recording, costs, gpu: mode.gpu, gpuPasses };
  });
  const { entries, tools, costs, gpu, gpuPasses } = full;
  let denied = 0;
  for (const flags of [[], ["--debug"], ["--write"]]) {
    await session(name, flags, async (rpc) => {
      assert.deepEqual(rpc.tools, tools);
      const ask = client(rpc);
      const visible = await restricted(ask, entries, flags);
      denied += entries.size - visible.size;
      const api = actions(ask, visible, exercised);
      assert.equal((await api.read("game.status")).tick, 0);
      if (flags.includes("--write")) await replay(full.recording, api, ask);
    });
  }
  const missing = [...entries.keys()].filter((id) => !exercised.has(id));
  assert.deepEqual(missing, [], `Unverified operations in ${name}`);
  const playbackTicks = await follow(name, full.recording, tools);
  const count = (permission) =>
    [...entries.values()].filter((op) => op.permission === permission).length;
  const report = {
    scene: name,
    read: count("read"),
    write: count("write"),
    debug: count("debug"),
    paired: [...entries.values()].filter((op) => {
      const grants = [op.permission, ...(op.requires ?? [])];
      return grants.includes("debug") && grants.includes("write");
    }).length,
    discovered: full.discovered,
    described: entries.size,
    exercised: exercised.size,
    denied,
    playbackTicks,
    gpu,
    gpuPasses,
    ...costs,
    fullDetailsBytes: size([...entries.values()]),
  };
  return { tools, report };
}

async function temporal(tools, mode) {
  const query = `garden.${mode}.`;
  const exercised = new Set();
  const { entries, discovered } = await session(
    "momiji",
    [`--${mode}`, "--debug", "--write"],
    async (rpc) => {
      assert.deepEqual(rpc.tools, tools);
      const ask = client(rpc);
      const catalog = await discover(ask, query);
      const { read, debug, write } = actions(ask, catalog.entries, exercised);
      const before = await read(`${query}stats`);
      assert.ok(before.valid && before.historyBytes > 0);
      const pixel = await debug(`${query}sample`, { x: 76, y: 19 });
      assert.equal(pixel.frame, before.frames);
      assert.ok(pixel.color.every(Number.isFinite));
      assert.equal((await write(`${query}reset`)).valid, false);
      assert.equal((await read(`${query}stats`)).lastReset, "manual");
      return catalog;
    },
  );
  let denied = 0;
  for (const flags of [[], ["--debug"], ["--write"]]) {
    await session("momiji", [`--${mode}`, ...flags], async (rpc) => {
      assert.deepEqual(rpc.tools, tools);
      const visible = await restricted(client(rpc), entries, flags, query);
      denied += entries.size - visible.size;
    });
  }
  return { discovered, described: entries.size, exercised: exercised.size, denied };
}

export async function coverage(names = scenes(root)) {
  let tools;
  const shared = new Map();
  const reports = [];
  for (const scene of names) {
    const row = await audit(scene, tools, shared);
    tools ??= row.tools;
    reports.push(row.report);
  }
  assert.ok(tools);
  return {
    toolBytes: size(tools),
    scenes: reports,
    taa: await temporal(tools, "taa"),
    tsr: await temporal(tools, "tsr"),
  };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await coverage(), null, 2));
  } catch (error) {
    console.error(error.message.slice(0, 1024));
    process.exitCode = 1;
  }
}
