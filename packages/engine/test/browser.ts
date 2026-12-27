import {
  type Agent,
  component,
  createEngine,
  event,
  inputCommand,
  inspectComponent,
  type ReplayTape,
  replayOperations,
  schema as s,
  type TraceFrame,
  type TracePage,
} from "@crystal/engine";
import type { GPUFrame } from "@crystal/gpu";
import { compileGraph, timedPass } from "@crystal/graph";

function expect(test: unknown, reason: string): asserts test {
  if (!test) throw Error(reason);
}

export async function checkEngine() {
  const engine = await createEngine<number>(new OffscreenCanvas(16, 8));
  const points = component<{ score: number }>("points");
  const player = engine.world.create();
  engine.world.set(player, points, { score: 0 });
  const state = () => engine.world.singleton(points);
  const agent = engine.connect(["read", "write", "debug"]);
  const log: number[] = [];
  engine.use({
    name: "counter",
    systems: [
      {
        phase: "update",
        run: ({ inputs }) => {
          for (const input of inputs) state().score += input;
        },
      },
    ],
    draw: ({ tick, encoder, view }) => {
      log.push(tick);
      encoder
        .beginRenderPass({
          colorAttachments: [
            { view, loadOp: "clear", storeOp: "store", clearValue: [state().score / 255, 0, 0, 1] },
          ],
        })
        .end();
    },
    operations: [
      inspectComponent(engine.world, points, {
        id: "play.points",
        summary: "Read scores",
        project: ({ score }) => score,
      }),
      inputCommand(engine, {
        id: "play.add",
        summary: "Add points",
        input: s.object({ amount: s.integer({ minimum: 1, maximum: 50 }) }),
        command: ({ amount }) => amount,
      }),
    ],
  });
  try {
    engine.send(12);
    await engine.step();
    expect(state().score === 12, "Developer input missed the tick");
    expect((await agent.invoke("play.add", { amount: 12 })).ok, "Agent send failed");
    expect(state().score === 12, "State changed before the tick");
    const result = await agent.invoke("game.step", { count: 1 });
    expect(result.ok && state().score === 24, "Agent tick missed the input");
    const scores = await requests(agent)<{ id: number; value: number }[]>("play.points", {
      entities: [player],
    });
    expect(scores[0].value === 24, "Component projection missed the tick");
    expect(log.join(",") === "1,2", "Render must follow complete ticks");
    expect(!engine.connect(["read"]).describe("play.add").ok, "Write permission leaked");
    const pixels = await engine.capture();
    expect(pixels.data[0] === 24, "Readback does not reflect the score");
    await engine.unuse("counter");
    expect(!agent.describe("play.add").ok, "Uninstalled operation stayed visible");
    expect(!agent.describe("play.points").ok, "Uninstalled score projection stayed visible");
  } finally {
    await engine.dispose();
  }
  expect(!agent.describe("game.step").ok, "Disposed engine stayed callable");
}

export async function checkClock() {
  const canvas = document.createElement("canvas");
  const engine = await createEngine(canvas, { hz: 120 });
  const agent = engine.connect(["debug", "write", "read"]);
  const names = [
    "game.status",
    "game.pause",
    "game.resume",
    "game.step",
    "world.entities",
    "gpu.inspect",
    "gpu.sample",
    "gpu.preview",
    "debug.history",
  ];
  try {
    for (const name of names) expect(agent.describe(name).ok, `Undiscoverable operation ${name}`);
    engine.resize(50, 40, 2);
    engine.use({
      name: "clear",
      systems: [],
      draw: ({ encoder, view }) => {
        encoder
          .beginRenderPass({
            colorAttachments: [
              { view, loadOp: "clear", storeOp: "store", clearValue: [1, 0, 0, 1] },
            ],
          })
          .end();
      },
    });
    engine.start();
    const later = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    for (let i = 0; i < 20 && engine.tick === 0; i++) await later();
    expect(engine.tick > 0, "Frame clock did not advance");
    await agent.invoke("game.pause");
    const current = engine.tick;
    await later();
    await later();
    expect(current === engine.tick, "Paused clock advanced");
    const result = await agent.invoke("gpu.sample", { x: 99, y: 79 });
    expect(
      result.ok && JSON.stringify(result.value).includes("[255,0,0,255]"),
      "Wrong sampled pixel",
    );
    const preview = await agent.invoke("gpu.preview", { maxWidth: 70, maxHeight: 32 });
    expect(preview.ok, "Preview failed");
    const picture = preview.value as {
      width: number;
      height: number;
      mimeType: string;
      data: string;
    };
    expect(
      picture.width === 40 && picture.height === 32,
      "Preview stretched or exceeded its bound",
    );
    expect(picture.mimeType === "image/png", "Wrong preview type");
    const bytes = Uint8Array.from(atob(picture.data), (ch) => ch.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    try {
      expect(image.width === 40 && image.height === 32, "Encoded PNG dimensions differ");
      const paint = new OffscreenCanvas(1, 1).getContext("2d");
      expect(paint, "Cannot check the pixel");
      paint.drawImage(image, 0, 0);
      expect(
        paint.getImageData(0, 0, 1, 1).data.join(",") === "255,0,0,255",
        "Preview color mismatch",
      );
    } finally {
      image.close();
    }
    const original = await agent.invoke("gpu.preview");
    expect(
      original.ok && JSON.stringify(original.value).includes('"width":100'),
      "Upscaled the frame",
    );
    expect(!engine.connect(["read"]).describe("gpu.preview").ok, "Preview bypassed debug grant");
    for (const maxWidth of [0, 1.5, 1025]) {
      const invalid = await agent.invoke("gpu.preview", { maxWidth });
      expect(!invalid.ok && invalid.error.code === "INVALID_ARGUMENT", "Accepted invalid width");
    }
    expect(current === engine.tick, "Diagnostic advanced simulation");
    await Promise.all([engine.step(2), engine.step(3)]);
    expect(engine.tick === current + 5, "Manual ticks overlapped");
  } finally {
    await engine.dispose();
  }
}

export async function checkResourcePolicy() {
  const engine = await createEngine(new OffscreenCanvas(8, 8), {
    memory: { ram: 256, vram: 512, idleFrames: 2 },
  });
  const agent = engine.connect(["read", "write", "debug"]);
  try {
    const active = engine.resources.reserve("visible", { ram: 32 });
    let freed = 0;
    const cache = engine.resources.asset({
      label: "scratch",
      vram: 256,
      create: () =>
        engine.surface.device.createBuffer({ size: 256, usage: GPUBufferUsage.COPY_DST }),
      dispose: (value) => {
        freed++;
        value.destroy();
      },
    });
    cache.acquire().release();
    const status = await agent.invoke("resources.status", {});
    expect(
      status.ok && JSON.stringify(status).includes('"idle":256'),
      "Idle GPU buffer was invisible",
    );
    const list = await agent.invoke("resources.list", { limit: 1 });
    expect(list.ok && JSON.stringify(list.value).includes("visible"), "Missing asset label");
    expect(
      !engine.connect(["read"]).describe("resources.trim").ok,
      "Read-only agent can release assets",
    );
    const trim = await agent.invoke("resources.trim", { vram: 0 });
    expect(
      trim.ok && engine.resources.status().ram.pinned === 32 && freed === 1,
      "Trimmed an active resource",
    );
    cache.acquire().release();
    await engine.render();
    expect(engine.resources.status().vram.idle === 256, "Trimmed idle resource early");
    await engine.render();
    expect(engine.resources.status().vram.used === 0, "Idle cache retained after expiry");
    active.release();
    cache.acquire().release();
  } finally {
    await engine.dispose();
  }
  expect(engine.resources.status().count === 0, "Resource leaked on disposal");
}

export async function checkAfterSubmit() {
  const engine = await createEngine(new OffscreenCanvas(4, 4));
  const order: string[] = [];
  try {
    engine.use({
      name: "feedback",
      systems: [],
      draw: ({ afterSubmit }) => {
        afterSubmit(() => {
          order.push("read");
        });
        order.push("encode");
      },
    });
    engine.use({
      name: "overlay",
      systems: [],
      draw: () => {
        order.push("overlay");
      },
    });
    await engine.render();
    expect(
      order.join(",") === "encode,overlay,read",
      "Feedback was processed before the last pass",
    );
  } finally {
    await engine.dispose();
  }
}

function requests(agent: Agent) {
  return async <T>(id: string, args = {}) => {
    const reply = await agent.invoke(id, args);
    expect(reply.ok, `${id} unavailable`);
    return reply.value as T;
  };
}

export async function checkFrameTrace() {
  const engine = await createEngine(new OffscreenCanvas(4, 4));
  const agent = engine.connect(["debug"]);
  const observer = engine.connect(["read", "write"]);
  const call = requests(agent);
  const touch = event<number>("touch");
  const graph = compileGraph(
    [
      { name: "Lighting", writes: ["output"], run() {} },
      { name: "Offscreen", writes: ["unused"], run() {} },
    ],
    { outputs: ["output"] },
  );
  const draws: number[] = [];
  engine.use({
    name: "board",
    systems: [
      {
        phase: "physics",
        async run({ events }) {
          await Promise.resolve();
          events.emit(touch, 33);
        },
      },
    ],
    draw({ frame }) {
      draws.push(frame);
      engine.resources.reserve("transient", { ram: 88, vram: 32 }).release();
      graph.run({});
    },
  });
  try {
    for (const id of ["trace.configure", "trace.frames", "trace.frame"]) {
      expect(!observer.describe(id).ok, "Trace leaked outside debug");
      const reply = await observer.invoke(id, { enabled: true });
      expect(!reply.ok && reply.error.code === "NOT_FOUND", "Trace invoked without permission");
    }
    await engine.step();
    const off = await call<TracePage>("trace.frames");
    expect(!off.enabled && !off.count, "Trace enabled by default");
    await call("trace.configure", { enabled: true });
    await engine.step(2);
    const list = await call<TracePage>("trace.frames");
    const first = list.items[0];
    expect(
      list.items.length === 1 && first.frame === draws[1] && first.tick === 3,
      "Frame and tick disconnected",
    );
    expect(first.events === 2 && first.systems === 2 && first.passes === 1, "Wrong sample counts");
    expect(
      first.ram.peak === 88 && first.vram.peak === 32 && first.vram.used === 0,
      "Resources missed their peak",
    );
    const detail = await call<TraceFrame>("trace.frame", { sequence: first.sequence });
    expect(detail.systems.map((s) => s.tick).join(",") === "2,3", "Missing catch-up ticks");
    expect(
      detail.systems.every((s) => s.plugin === "board" && s.awaited && s.events === 1),
      "Missing physics",
    );
    expect(
      detail.draws[0].plugin === "board" && detail.draws[0].cpuEncodeMs >= 0,
      "Draw not timed",
    );
    const pass = detail.passes[0];
    expect(
      pass.id === 1 && pass.parent === 0 && pass.cpuSelfMs === pass.cpuEncodeMs,
      "Missing pass attribution",
    );
    expect(
      pass.name === "Lighting" && pass.plugin === "board" && pass.cpuEncodeMs >= 0,
      "Wrong pass",
    );
  } finally {
    await engine.dispose();
  }
  expect(!agent.describe("trace.frames").ok, "Trace outlived engine");
}

export async function checkTraceRetention() {
  const engine = await createEngine(new OffscreenCanvas(4, 4));
  const agent = engine.connect(["debug"]);
  const call = requests(agent);
  const frames = (args = {}) => call<TracePage>("trace.frames", args);
  const frame = (sequence: number) => call("trace.frame", { sequence });
  try {
    for (const args of [
      { capacity: 0 },
      { capacity: 121 },
      { every: 0 },
      { every: 1.5 },
      { every: 601 },
      { gpuSlots: 0 },
      { gpuSlots: 1.1 },
      { gpuSlots: 33 },
    ]) {
      const reply = await agent.invoke("trace.configure", { enabled: true, ...args });
      expect(
        !reply.ok && reply.error.code === "INVALID_ARGUMENT",
        "Accepted invalid sampling settings",
      );
    }
    const configured = await agent.invoke("trace.configure", {
      enabled: true,
      capacity: 2,
      every: 2,
    });
    expect(configured.ok, "Sampling interval unavailable");
    await engine.render();
    const first = (await frames()).items[0].sequence;
    await engine.step();
    await engine.capture();
    await engine.render();
    await engine.step();
    const page = await frames({ after: 0, limit: 1 });
    expect(page.count === 2 && page.more && page.items.length === 1, "Wrong ring window");
    const middle = page.items[0];
    expect(
      middle.source === "capture" && middle.frame === 3 && middle.tick === 1,
      "Skipped the wrong frame",
    );
    const latest = await frames({ after: middle.sequence });
    expect(
      !latest.more && latest.items.length === 1 && latest.items[0].frame === 5,
      "Broken frame pagination",
    );
    expect((await frame(first)) === null, "Overwritten frame survived");
    expect(await frame(middle.sequence), "Frame evicted too soon");
    await agent.invoke("trace.configure", { enabled: false });
    await engine.render();
    expect(
      (await frames()).count === 0 && (await frame(middle.sequence)) === null,
      "Stopped trace held old samples",
    );
    await agent.invoke("trace.configure", { enabled: true });
    await engine.render();
    expect(
      (await frames()).items[0].sequence > latest.items[0].sequence,
      "Reused a stale frame sequence",
    );
  } finally {
    await engine.dispose();
  }
}

export async function checkTraceBounds() {
  const engine = await createEngine(new OffscreenCanvas(4, 4));
  const call = requests(engine.connect(["debug"]));
  const boom = Error("Solver stopped");
  const note = event<string>("note");
  engine.use({
    name: "solver",
    systems: [
      {
        phase: "physics",
        async run({ tick, events }) {
          events.emit(note, "Hidden payload");
          if (tick === 601) throw boom;
        },
      },
    ],
  });
  const latest = async () => {
    const page = await call<TracePage>("trace.frames");
    const item = page.items.at(-1);
    expect(item, "Missing frame summary");
    return call<TraceFrame>("trace.frame", { sequence: item.sequence });
  };
  try {
    await call("trace.configure", { enabled: true });
    await engine.step(600);
    const burst = await latest();
    expect(
      burst.systems.length === 256 && burst.summary.systems === 600,
      "Long step overflowed detail window",
    );
    expect(
      burst.summary.truncated && burst.systems.at(-1)?.tick === 600,
      "Trace concealed its cutoff or final tick",
    );
    expect(
      burst.summary.events === 600 && !JSON.stringify(burst).includes("Hidden payload"),
      "Trace retained event contents or lost counts",
    );
    try {
      await engine.step();
    } catch (error) {
      expect(error === boom, "Trace replaced a system error");
    }
    const failed = await latest();
    expect(
      failed.summary.failed && failed.summary.frame === null && failed.summary.tick === 600,
      "Published a failed tick",
    );
    expect(
      failed.systems[0].tick === 601 && failed.systems[0].failed,
      "Failed system went missing",
    );
    await engine.unuse("solver");
    await engine.step();
    const clean = await latest();
    expect(
      !clean.summary.failed && clean.systems.length === 0,
      "Trace retained an unloaded system",
    );
  } finally {
    await engine.dispose();
  }
}

export async function checkAtomicInstall() {
  const engine = await createEngine(new OffscreenCanvas(4, 4));
  const agent = engine.connect(["read"]);
  const detail = agent.describe("game.status");
  expect(detail.ok, "Missing baseline operation");
  const page = agent.search({ limit: 1 });
  expect(page.ok && page.value.nextCursor, "No continuation to test");
  const badge = inspectComponent(engine.world, component<number>("badge"), {
    id: "player.badge",
    summary: "Read badge score",
    project: (value) => value,
  });
  try {
    let refused = 0;
    for (const module of [
      { name: "invalid", systems: [], requires: ["missing"], operations: [badge] },
      { name: "duplicate", systems: [], operations: [badge, badge] },
    ]) {
      try {
        engine.use(module);
      } catch {
        refused++;
      }
    }
    expect(
      refused === 2 && !engine.inspect().plugins.length && !agent.describe("player.badge").ok,
      "Half-installed plugin",
    );
    expect(
      (await agent.invoke("game.status", {}, detail.value.revision)).ok,
      "Failed install invalidated a contract",
    );
    engine.use({ name: "silent", systems: [] });
    expect(
      agent.search({ limit: 1, cursor: page.value.nextCursor }).ok,
      "Empty install invalidated pagination",
    );
    engine.use({ name: "badge", systems: [], operations: [badge] });
    expect(
      !(await agent.invoke("game.status", {}, detail.value.revision)).ok,
      "Real changes did not invalidate contracts",
    );
    await engine.unuse("badge");
    expect(!agent.describe("player.badge").ok, "Leaked contract");
  } finally {
    await engine.dispose();
  }
}

export async function checkEngineReplay() {
  const target = async () => {
    const engine = await createEngine<number>(new OffscreenCanvas(8, 8), { seed: 3 });
    const score = component<number>("score");
    const player = engine.world.create();
    const draws: number[] = [];
    engine.world.set(player, score, 0);
    engine.use({
      name: "trial",
      systems: [
        {
          phase: "update",
          run({ world, inputs }) {
            for (const points of inputs) world.set(player, score, world.singleton(score) + points);
          },
        },
      ],
      draw({ tick }) {
        draws.push(tick);
      },
    });
    return { engine, draws, score: () => engine.world.singleton(score) };
  };
  const first = await target();
  const second = await target();
  try {
    const baseline = first.engine.connect(["write"]);
    expect(!baseline.describe("replay.start").ok, "Unconfigured replay exposed");
    const finish = first.engine.record();
    first.engine.send(42);
    await first.engine.step(2);
    const tape = finish();
    const call = requests(second.engine.connect(["debug"]));
    await call("trace.configure", { enabled: true });
    const run = second.engine.replay(tape);
    tape.events[0].inputs[0] = 99;
    await run;
    expect(
      second.score() === 42 && second.draws.join(",") === "2",
      "Engine replay did not restore the same final frame",
    );
    const { items } = await call<TracePage>("trace.frames");
    expect(
      items[0].source === "replay" && items[0].tick === 2 && items[0].systems === 2,
      "Untraceable replay",
    );
    let rejected = false;
    try {
      await second.engine.replay(tape);
    } catch {
      rejected = true;
    }
    expect(rejected && second.score() === 42, "Played over a used world");
  } finally {
    await first.engine.dispose();
    await second.engine.dispose();
  }
}

export async function checkLoadedReplay() {
  const engine = await createEngine<string>(new OffscreenCanvas(4, 4), { hz: 120 });
  const draws: number[] = [];
  const inputs: string[] = [];
  engine.use({
    name: "trial",
    systems: [
      {
        phase: "update",
        run(step) {
          inputs.push(...step.inputs);
        },
      },
    ],
    draw({ tick, encoder, view }) {
      draws.push(tick);
      encoder
        .beginRenderPass({
          colorAttachments: [
            { view, loadOp: "clear", storeOp: "store", clearValue: [tick / 6, 0, 0, 1] },
          ],
        })
        .end();
    },
    operations: [
      ...replayOperations(engine, { scene: "trial/v1", input: s.enum(["a", "b"]) }),
      inputCommand(engine, {
        id: "trial.input",
        summary: "Send a live command",
        input: s.object({}),
        command: () => "live",
      }),
    ],
  });
  const tape = {
    scene: "trial/v1",
    hz: 120,
    seed: 1,
    plugins: ["trial"],
    endTick: 6,
    events: [
      { tick: 2, inputs: ["a"] },
      { tick: 6, inputs: ["b"] },
    ],
  };
  const call = requests(engine.connect(["read", "write"]));
  const status = () => call<ReturnType<typeof engine.inspect>>("game.status");
  try {
    await call("replay.play", { tape, mode: "load" });
    const initial = await status();
    expect(initial.paused && !initial.tick && initial.replay?.active, "Tape ran on load");
    expect(!engine.send("key").queued, "Accepted direct input during playback");
    expect(!(await call<{ queued: boolean }>("trial.input")).queued, "Accepted agent input");
    await call("game.step", { count: 2 });
    expect(inputs.join() === "a" && engine.tick === 2, "Missed the first command");
    await call("game.resume");
    const later = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    for (let i = 0; i < 30 && !engine.inspect().paused; i++) await later();
    await later();
    await later();
    const end = await status();
    expect(end.paused && end.tick === 6 && end.replay?.active === false, "Missed the endpoint");
    expect(inputs.join() === "a,b", "Live input leaked into the tape");
    expect(draws.at(-1) === 6 && draws.at(-2) !== 6, "Final frame was skipped or redrawn");
    expect((await engine.sample(0, 0)).rgba[0] === 255, "Last frame was not visible");
    expect(engine.send("key").queued, "Input remained blocked");
  } finally {
    await engine.dispose();
  }
}

export async function checkPlaybackQueue() {
  const engine = await createEngine<number>(new OffscreenCanvas(4, 4));
  const tape = {
    hz: 60,
    seed: 1,
    plugins: ["counter"],
    endTick: 2,
    events: [{ tick: 2, inputs: [42] }],
  };
  const draws: number[] = [];
  let score = 0;
  engine.use({
    name: "counter",
    systems: [
      {
        phase: "input",
        run({ inputs }) {
          score += inputs[0] ?? 1;
        },
      },
    ],
    draw({ tick }) {
      draws.push(tick);
    },
  });
  try {
    const load = engine.loadReplay(tape);
    tape.events[0].inputs[0] = 999;
    await load;
    await Promise.all([engine.step(600), engine.step()]);
    expect(draws.join() === "0,2" && score === 43, "Queued steps passed the replay endpoint");
    await engine.step();
    expect(engine.tick === 3, "Live steps failed after playback");
  } finally {
    await engine.dispose();
  }
}

export async function checkPlaybackPause() {
  const engine = await createEngine<string>(new OffscreenCanvas(4, 4), { maxSteps: 1 });
  const call = requests(engine.connect(["write"]));
  const frames: number[] = [];
  let release: () => void = () => {};
  let started = 0;
  engine.use({
    name: "worker",
    systems: [
      {
        phase: "physics",
        run({ tick }) {
          started = tick;
          return new Promise<void>((resolve) => {
            release = resolve;
          });
        },
      },
    ],
    draw({ tick }) {
      frames.push(tick);
    },
  });
  async function runUntilWorker(tick: number) {
    engine.start();
    for (let i = 0; i < 30 && started < tick; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(started === tick && engine.tick === tick - 1, "Unexpected in-flight tick");
  }
  try {
    await engine.loadReplay({ hz: 60, seed: 1, plugins: ["worker"], events: [], endTick: 3 });
    await runUntilWorker(1);
    const pause = call<ReturnType<typeof engine.inspect>>("game.pause");
    expect(!engine.send("touch").queued, "Input accepted while waiting for physics");
    release();
    const state = await pause;
    expect(state.paused && state.replay?.active && state.tick === 1, "Lost the paused cursor");
    expect(frames.at(-1) === 1, "Pause did not wait for the current frame");
    await runUntilWorker(2);
    const disposing = engine.dispose();
    release();
    await disposing;
    expect(frames.at(-1) === 2 && !engine.inspect().replay, "Disposal lost or retained a frame");
  } finally {
    release();
    await engine.dispose();
  }
}

export async function checkReplayOperations() {
  const open = async (scene: string) => {
    const engine = await createEngine<string>(new OffscreenCanvas(4, 4));
    const log: string[] = [];
    engine.use({
      name: "trial",
      systems: [
        {
          phase: "input",
          run({ inputs }) {
            log.push(...inputs);
          },
        },
      ],
      operations: replayOperations(engine, { scene, input: s.enum(["left", "right"]) }),
    });
    return { engine, log, agent: engine.connect(["write"]) };
  };
  const first = await open("trial/v1");
  const next = await open("trial/v1");
  try {
    for (const id of ["replay.start", "replay.finish", "replay.play"]) {
      const viewer = first.engine.connect(["read", "debug"]);
      expect(
        !viewer.describe(id).ok && !(await viewer.invoke(id)).ok,
        "Replay available without write permission",
      );
    }
    const call = requests(first.agent);
    expect(!(await first.agent.invoke("replay.finish")).ok, "Recorded without opt-in");
    await call("replay.start");
    first.engine.send("left");
    await first.engine.step(2);
    first.engine.send("private");
    await first.engine.step();
    const tape = await call<ReplayTape<string>>("replay.finish");
    expect(
      tape.truncated && tape.endTick === 2 && !JSON.stringify(tape).includes("private"),
      "Leaked an unapproved input",
    );
    for (const invalid of [
      { ...tape, scene: "trial/v2" },
      { ...tape, endTick: 3601 },
      { ...tape, events: [{ tick: 1, inputs: ["private"] }] },
      { ...tape, events: [...tape.events, { tick: 1, inputs: ["right"] }] },
      { ...tape, seed: 55 },
      { ...tape, hz: 120 },
      { ...tape, plugins: ["other"] },
      {
        ...tape,
        events: [
          { tick: 1, inputs: Array(600).fill("left") },
          { tick: 2, inputs: Array(600).fill("right") },
        ],
      },
    ]) {
      for (const args of [{ tape: invalid }, { tape: invalid, mode: "load" }]) {
        const reply = await next.agent.invoke("replay.play", args);
        expect(
          !reply.ok && !next.engine.tick && !next.log.length && !next.engine.inspect().replay,
          "Invalid replay touched the world",
        );
      }
    }
    await requests(next.agent)("replay.play", { tape });
    expect(
      next.log.join(",") === "left" && next.engine.tick === 2 && next.engine.inspect().paused,
      "Wrong replay target",
    );
    await next.engine.unuse("trial");
    expect(!next.agent.describe("replay.play").ok, "Operation outlived the scene");
  } finally {
    await first.engine.dispose();
    await next.engine.dispose();
  }
}

export async function checkReplaySpan() {
  const source = await createEngine<string>(new OffscreenCanvas(4, 4));
  const player = await createEngine<string>(new OffscreenCanvas(4, 4));
  const config = { scene: "trial/v1", input: s.enum(["left"]), maxTicks: 36000 };
  const seen: number[] = [];
  try {
    for (const n of [0, -1, 1.5, NaN, Infinity, 36001]) {
      let rejected = false;
      try {
        replayOperations(source, { ...config, maxTicks: n });
      } catch (error) {
        rejected = error instanceof RangeError;
      }
      expect(rejected, `Invalid replay step limit accepted: ${n}`);
    }
    for (const game of [source, player])
      game.use({
        name: "trial",
        systems: [
          {
            phase: "input",
            run({ tick, inputs }) {
              if (inputs.length) seen.push(tick);
            },
          },
        ],
        operations: replayOperations(game, config),
      });
    const record = requests(source.connect(["write"]));
    const limits = await record<{ maxTicks: number; maxInputs: number; maxBytes: number }>(
      "replay.start",
    );
    expect(
      limits.maxTicks === 36000 && limits.maxInputs === 1024 && limits.maxBytes === 131072,
      "Unexpected replay limits",
    );
    await source.step(35999);
    source.send("left");
    await source.step(2);
    const tape = await record<ReplayTape<string>>("replay.finish");
    expect(
      tape.truncated && tape.endTick === 36000 && tape.events[0]?.tick === 36000,
      "Lost the final valid input or kept an extra tick",
    );
    const writer = player.connect(["write"]);
    for (const mode of [{}, { mode: "load" }]) {
      const reply = await writer.invoke("replay.play", {
        ...mode,
        tape: { ...tape, endTick: 36001 },
      });
      expect(
        !reply.ok && reply.error.code === "INVALID_ARGUMENT",
        "Accepted tape beyond the configured limit",
      );
    }
    const play = requests(writer);
    await play("replay.play", { tape, mode: "load" });
    await player.step(35999);
    await play("game.step", { count: 1 });
    expect(
      seen.join(",") === "36000,36000" && player.tick === 36000 && !player.inspect().replay?.active,
      "The last input missed its step",
    );
  } finally {
    await source.dispose();
    await player.dispose();
  }
}

export async function checkReplayBudget() {
  const engine = await createEngine<string>(new OffscreenCanvas(4, 4));
  const input = s.string({ maxLength: 65_536 });
  const settings = { scene: "chat/v1", input };
  const agent = engine.connect(["write"]);
  const call = requests(agent);
  const text = "潮".repeat(48_000);
  engine.use({ name: "messages", systems: [], operations: replayOperations(engine, settings) });
  try {
    const limits = await call<{ maxBytes: number }>("replay.start");
    const empty = await call<ReplayTape<string>>("replay.finish");
    const tape = { ...empty, endTick: 1, events: [{ tick: 1, inputs: [text] }] };
    const playback = await agent.invoke("replay.play", { tape });
    expect(!playback.ok && engine.tick === 0, "Oversized UTF-8 replay was accepted");
    const loaded = await agent.invoke("replay.play", { tape, mode: "load" });
    expect(!loaded.ok && !engine.inspect().replay, "Oversized UTF-8 replay was loaded");
    await call("replay.start");
    engine.send(text);
    await engine.step();
    const prefix = await call<ReplayTape<string>>("replay.finish");
    expect(
      prefix.truncated && prefix.events.length === 0 && prefix.endTick === 0,
      "Oversized input survived",
    );
    expect(
      new TextEncoder().encode(JSON.stringify(prefix)).length <= limits.maxBytes,
      "Oversized export",
    );
  } finally {
    await engine.dispose();
  }
}
export {
  checkCaptureFailures,
  checkPixelBudget,
  checkPreviewBudget,
  checkPreviewOrientation,
  checkReadbackPitch,
} from "./capture.ts";

export async function checkTimestampTrace() {
  const engine = await createEngine(new OffscreenCanvas(32, 32), { gpuTiming: true });
  const call = requests(engine.connect(["debug"]));
  const graph = compileGraph<GPUFrame>(
    [
      {
        name: "Clouds",
        sideEffect: true,
        run({ encoder, view }) {
          encoder.beginComputePass(timedPass(encoder, { label: "Wind" })).end();
          encoder
            .beginRenderPass(
              timedPass(encoder, {
                label: "Sky",
                colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }],
              }),
            )
            .end();
        },
      },
    ],
    { outputs: [] },
  );
  engine.use({ name: "horizon", systems: [], draw: graph.run });
  const frames = () => call<TracePage>("trace.frames");
  try {
    await call("trace.configure", { enabled: true });
    await engine.step();
    expect(
      (await frames()).gpu === "disabled" && !engine.resources.status().count,
      "Allocated disabled timer",
    );
    await call("trace.configure", { enabled: true, gpu: true, every: 2 });
    await engine.render();
    await engine.step();
    const page = await frames();
    const first = page.items[0];
    expect(
      first.frame === 2 && first.tick === 1 && page.count === 1 && first.passes === 1,
      "Wrong frame attribution",
    );
    if (!engine.surface.device.features.has("timestamp-query")) {
      expect(
        page.gpu === "unsupported" && first.gpu.status === "unsupported",
        "Missing CPU fallback",
      );
      return;
    }
    expect(
      page.gpu === "available" && engine.resources.status().count === 1,
      "Missing query budget",
    );
    await engine.surface.device.queue.onSubmittedWorkDone();
    const detail = await call<TraceFrame>("trace.frame", { sequence: first.sequence });
    expect(
      detail.summary.gpu.status === "ready" && detail.summary.gpu.ms !== null,
      "Unresolved GPU time",
    );
    expect(
      detail.gpuPasses.length === 2 &&
        detail.gpuPasses[0].kind === "compute" &&
        detail.gpuPasses[1].name === "Sky",
      "Missing passes",
    );
    for (const row of detail.gpuPasses)
      expect(
        row.plugin === "horizon" &&
          row.parent === detail.passes[0].id &&
          row.ms !== null &&
          row.ms >= 0,
        "Wrong pass attribution",
      );
    expect(!engine.surface.inspect().issues.length, "Timestamp query validation failure");
    await call("trace.configure", { enabled: true, gpu: true, capacity: 1 });
    engine.use({
      name: "broken",
      systems: [],
      draw() {
        throw Error("aborted draw");
      },
    });
    try {
      await engine.render();
    } catch (error) {
      expect(String(error).includes("aborted draw"), "Timing hid the original error");
    }
    const failure = (await frames()).items[0];
    expect(failure.failed && failure.gpu.status === "failed", "Measured an unsubmitted frame");
    await engine.unuse("broken");
    await engine.render();
    expect(engine.resources.status().count === 1, "Unsubmitted draw occupied its slot");
    await engine.render();
    expect(
      (await call("trace.frame", { sequence: failure.sequence })) === null,
      "Expired GPU frame remained in history",
    );
    await call("trace.configure", { enabled: false });
    await engine.surface.device.queue.onSubmittedWorkDone();
    expect(!engine.resources.status().count, "Stopped timer leaked buffers");
    expect(!(await frames()).count, "Late query restored an expired frame");
    await call("trace.configure", { enabled: true, gpu: true });
    await engine.render();
  } finally {
    await engine.dispose();
  }
  expect(!engine.resources.status().count, "Pending queries outlived the engine");
}

export async function checkTimestampSlots() {
  const engine = await createEngine(new OffscreenCanvas(4, 4), { gpuTiming: true });
  const call = requests(engine.connect(["debug"]));
  const configure = (options = {}) =>
    call<TracePage>("trace.configure", { enabled: true, gpu: true, ...options });
  try {
    const wide = await configure({ gpuSlots: 32, capacity: 1 });
    if (wide.gpu !== "available") {
      expect(wide.gpuSlots === 0, "Unavailable timestamps reported an active pool");
      return;
    }
    expect(wide.gpuSlots === 32 && !engine.resources.status().count, "Eager timestamp allocation");
    await engine.render();
    await configure({ gpuSlots: 1, capacity: 120 });
    await engine.surface.device.queue.onSubmittedWorkDone();
    const page = await call<TracePage>("trace.frames");
    expect(page.capacity === 120 && page.gpuSlots === 1, "Readback limit changed trace retention");
    expect(!page.count && !engine.resources.status().count, "Retained an obsolete timestamp pool");
    await engine.render();
    await engine.surface.device.queue.onSubmittedWorkDone();
    expect(engine.resources.status().count === 1, "Missing single-slot pool");
    expect((await configure()).gpuSlots === 3, "Retained a custom timestamp limit");
    expect(!engine.resources.status().count, "Previous pool survived reset");
    expect((await configure({ gpu: false })).gpuSlots === 0, "GPU timing stayed active");
  } finally {
    await engine.dispose();
  }
}

export async function checkTimestampFallbacks() {
  for (const gpuTiming of [false, true]) {
    const engine = await createEngine(new OffscreenCanvas(4, 4), {
      gpuTiming,
      memory: { ram: 0, vram: 0 },
    });
    const call = requests(engine.connect(["debug"]));
    try {
      await call("trace.configure", { enabled: true, gpu: true });
      await engine.step();
      const page = await call<TracePage>("trace.frames");
      const expected =
        page.gpu === "available" ? "budget" : gpuTiming ? "unsupported" : "not-requested";
      expect(
        page.items[0].gpu.status === expected && page.items[0].tick === 1,
        "Missing CPU-only sample",
      );
      expect(!engine.resources.status().count, "Failed allocation left a reservation");
    } finally {
      await engine.dispose();
    }
  }
}

export async function checkTimestampDeviceLoss() {
  const engine = await createEngine(new OffscreenCanvas(4, 4), { gpuTiming: true });
  const call = requests(engine.connect(["debug"]));
  try {
    await call("trace.configure", { enabled: true, gpu: true });
    await engine.step();
    const { device } = engine.surface;
    await device.queue.onSubmittedWorkDone();
    device.destroy();
    await device.lost;
    const page = await call<TracePage>("trace.frames");
    expect(!engine.resources.status().count, "Lost device retained timestamp buffers");
    expect(page.gpu === "lost" && page.items[0].tick === 1, "Device loss hid earlier samples");
    const state = await call<TracePage>("trace.configure", { enabled: true, gpu: true });
    expect(state.gpu === "lost", "Lost device reported usable timestamps");
  } finally {
    await engine.dispose();
  }
}

export async function checkSteppedPreview() {
  const engine = await createEngine(new OffscreenCanvas(81, 54));
  const client = engine.connect(["read", "debug", "write"]);
  const draws: number[] = [];
  engine.use({
    name: "counter",
    systems: [],
    draw: ({ encoder, view, tick }) => {
      draws.push(tick);
      const clearValue: GPUColor = draws.length === 1 ? [0, 1, 0, 1] : [1, 0, 0, 1];
      encoder
        .beginRenderPass({
          colorAttachments: [{ view, clearValue, loadOp: "clear", storeOp: "store" }],
        })
        .end();
    },
  });
  try {
    for (const grants of [["write"], ["debug"], ["debug", "read"]] as const) {
      const agent = engine.connect(grants);
      expect(
        !agent.describe("game.stepPreview").ok,
        "A single permission exposed a mutating screenshot",
      );
      expect(!(await agent.invoke("game.stepPreview")).ok, "A single permission advanced the game");
    }
    expect(
      !(await client.invoke("game.stepPreview", { maxWidth: 0 })).ok,
      "Invalid preview width accepted",
    );
    expect(!engine.tick && draws.length === 0, "Rejected request ticked");
    const reply = await client.invoke("game.stepPreview", {
      count: 3,
      maxWidth: 36,
      maxHeight: 48,
    });
    expect(reply.ok, "Failed to record the stepped frame");
    const picture = reply.value as {
      width: number;
      height: number;
      tick: number;
      frame: number;
      data: string;
    };
    expect(
      picture.tick === 3 && picture.frame === 1 && picture.width === 36 && picture.height === 24,
      "Wrong stepped frame",
    );
    expect(draws.join(",") === "3" && engine.inspect().paused, "A preview drew a second time");
    const bytes = Uint8Array.from(atob(picture.data), (ch) => ch.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    try {
      const paint = new OffscreenCanvas(1, 1).getContext("2d");
      expect(paint, "Missing preview readback");
      paint.drawImage(bitmap, 0, 0);
      expect(
        paint.getImageData(0, 0, 1, 1).data.join(",") === "0,255,0,255",
        "Preview includes an unintended repaint",
      );
    } finally {
      bitmap.close();
    }
    expect(engine.resources.status().count === 0, "A stepped preview was cached after delivery");
  } finally {
    await engine.dispose();
  }
  const poor = await createEngine(new OffscreenCanvas(64, 64), { memory: { vram: 4 } });
  try {
    const denied = await poor.connect(["write", "debug"]).invoke("game.stepPreview");
    expect(
      !denied.ok && poor.tick === 0 && poor.resources.status().denied === 1,
      "Capture reservation failure consumed game input",
    );
  } finally {
    await poor.dispose();
  }
}
