import { Catalog } from "@crystal/agent";
import { submitCommands } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";
import { taaOperations } from "@crystal/taa/agent";
import { check, matrix, scene } from "./scene.ts";

function change(a: Float32Array, b: Float32Array) {
  return a.reduce((value, pixel, i) => value + Math.abs(pixel - b[i]), 0);
}

export async function checkTemporalEdge(device: GPUDevice) {
  const { taa, paint, destroy } = scene(device);
  try {
    const phases = new Set<string>();
    let previous = await paint();
    phases.add(taa.inspect().jitter.join(","));
    check(change(previous.raw, previous.resolved) === 0, "First frame must match the HDR source");
    const reference = previous.raw.slice();
    let raw = 0;
    let resolved = 0;
    let error = 0;
    let filtered = 0;
    for (let frame = 1; frame < 24; frame++) {
      const next = taa.jitter();
      check(next.join() === taa.jitter().join(), "Inspecting the next phase must not advance it");
      if (frame < 8) phases.add(next.join(","));
      const current = await paint();
      if (frame < 8) {
        for (let i = 0; i < reference.length; i++) reference[i] += current.raw[i];
        if (frame === 7) for (let i = 0; i < reference.length; i++) reference[i] /= 8;
      }
      if (frame >= 16) {
        raw += change(current.raw, previous.raw);
        resolved += change(current.resolved, previous.resolved);
        error += change(current.raw, reference);
        filtered += change(current.resolved, reference);
      }
      previous = current;
    }
    check(phases.size === 8, "Jitter sequence lost samples");
    check(raw > 20 && resolved < 0.25 * raw, `Unstable edge, HDR variation ${raw} -> ${resolved}`);
    check(error > 20 && filtered < 0.5 * error, `Biased coverage, error ${error} -> ${filtered}`);
    const mixed = previous.resolved.findIndex((x) => x > 0.15 && x < 1.8);
    const display = previous.display[4 * mixed];
    check(
      mixed >= 0 && display > 50 && display < 248,
      "Post missed the accumulated linear HDR output",
    );
    const sample = await taa.readPixel(12, 42);
    check(
      sample.color[0] > 1.9 && sample.age === 8 && sample.depth === 0.25,
      "Missing HDR history",
    );
    console.log("TAA edge", JSON.stringify({ raw, resolved, error, filtered }));
  } finally {
    await destroy();
  }
}

export async function checkTemporalMotion(device: GPUDevice) {
  const { taa, square, paint, destroy } = scene(device);
  const background = matrix(0, 0, 0.25);
  background[0] = background[5] = 4;
  const back = {
    mesh: square,
    instances: [{ model: background, motionId: "back", tint: [0, 0, 1] as const, emissive: 1 }],
  };
  const batches = (x: number, y: number) => [
    back,
    {
      mesh: square,
      occluder: true,
      instances: [{ model: matrix(x, y, 0.75), motionId: "front", emissive: 3 }],
    },
  ];
  try {
    for (let i = 0; i < 8; i++) await paint({ batches: batches(-0.25, 0) });
    const moved = await paint({ batches: batches(0.25, 0.125) });
    let trail = 0;
    for (let y = 24; y < 40; y++) {
      for (let x = 16; x < 32; x++) trail = Math.max(trail, moved.resolved[64 * y + x]);
    }
    check(trail < 0.001, `Residual red in the newly visible blue background ${trail}`);
    const revealed = await taa.readPixel(26, 29);
    check(
      revealed.age === 1 && revealed.depth === 0.25 && revealed.color[2] === 1,
      "Previous foreground survived a disocclusion",
    );
    const tracked = await taa.readPixel(44, 22);
    check(tracked.age > 1 && tracked.color[0] === 3, "Motion did not track a translated object");
    const camera = { position: [-0.25, -0.25, -1], viewProjection: matrix(0.25, 0.25) } as const;
    await paint({ batches: batches(0.25, 0.125), camera });
    check(
      (await taa.readPixel(51, 17)).age > 1,
      "Camera reprojection used an incorrect displacement",
    );
    await paint({ batches: [back], camera });
    const uncovered = await taa.readPixel(51, 17);
    check(uncovered.age === 1 && uncovered.color[0] === 0, "Removed occluder left a ghost");
    background[14] = 0.7499;
    await paint({ batches: batches(-0.25, 0), resetHistory: true });
    const shallow = await paint({ batches: batches(-0.1875, 0) });
    check(
      shallow.resolved[32 * 64 + 17] < 0.001,
      "Motion boundary with similar depths left a ghost",
    );
  } finally {
    await destroy();
  }
}

async function expectError(
  run: () => unknown,
  kind: new (message?: string) => Error,
  reason: string,
) {
  try {
    await run();
  } catch (error) {
    if (error instanceof kind) return;
    throw error;
  }
  throw Error(reason);
}

export async function checkTemporalReset(device: GPUDevice) {
  const { taa, paint, record, destroy } = scene(device);
  try {
    check(!taa.inspect().valid, "History should start empty");
    await expectError(() => taa.readPixel(0, 0), Error, "Expected no history");
    await paint();
    await paint();
    const cut = await paint({ resetHistory: true });
    check(
      change(cut.raw, cut.resolved) === 0 && taa.inspect().lastReset === "renderer",
      "Camera cut blended history",
    );
    check((await taa.readPixel(12, 42)).age === 1, "History age survived a cut");
    const sequence = new Set([taa.inspect().jitter.join()]);
    for (let frame = 1; frame < 8; frame++) {
      await paint();
      sequence.add(taa.inspect().jitter.join());
    }
    check(sequence.size === 8, "Repeated jitter after camera cut");
    taa.reset();
    check(!taa.inspect().valid, "Manual reset did not discard history");
    await expectError(() => taa.readPixel(1, 1), Error, "Invalid history remained inspectable");
    const reset = await paint();
    check(
      change(reset.raw, reset.resolved) === 0 && taa.inspect().lastReset === "manual",
      "Ignored explicit reset",
    );
    const encoder = device.createCommandEncoder();
    const { color, inputs } = record(encoder, { width: 45, height: 29 });
    taa.resolve(encoder, color, inputs);
    device.queue.submit([encoder.finish()]);
    const state = taa.inspect();
    check(
      state.lastReset === "resize" && state.sinceReset === 1,
      "Expected independent history on resize",
    );
    check(
      state.width === 45 && state.height === 29 && state.historyBytes === 45 * 29 * 24,
      "History dimensions differ",
    );
    check((await taa.readPixel(44, 28)).age === 1, "History survived a resize");
    await expectError(() => taa.readPixel(45, 1), RangeError, "Invalid history coordinates");
    taa.destroy();
    check(
      !taa.inspect().valid && taa.inspect().historyBytes === 0,
      "Destroyed state retained textures",
    );
    await expectError(() => taa.jitter(), Error, "Cannot jitter after destruction");
    await expectError(
      () => taa.resolve(encoder, color, inputs),
      Error,
      "Cannot resolve after destruction",
    );
  } finally {
    await destroy();
  }
}

export async function checkTemporalBudget(device: GPUDevice) {
  const budget = new Memory({ vram: 64 * 64 * 24 + 16 });
  const { taa, paint, record, destroy } = scene(device, budget);
  try {
    await paint();
    check(budget.status().vram.used === 64 * 64 * 24 + 4, "Unexpected history allocation");
    const encoder = device.createCommandEncoder();
    const { color, inputs } = record(encoder, { width: 128 });
    await expectError(
      () => taa.resolve(encoder, color, inputs),
      BudgetError,
      "Oversized resize accepted",
    );
    device.queue.submit([encoder.finish()]);
    check(
      !taa.inspect().valid && budget.status().vram.used === 64 * 64 * 24 + 4,
      "Failed resize leaked or reused history",
    );
    const recovered = await paint();
    check(change(recovered.raw, recovered.resolved) === 0, "Missed frame retained stale history");
    const pending = taa.readPixel(8, 8);
    taa.destroy();
    check(budget.status().vram.pending >= 64 * 64 * 24, "Early release of submitted history");
    check((await pending).age === 1, "Destroy interrupted an in-flight history read");
  } finally {
    await destroy();
  }
}

export async function checkTemporalExposure(device: GPUDevice) {
  const { taa, paint, destroy } = scene(device);
  try {
    for (let i = 0; i < 7; i++) await paint();
    const reference = await paint();
    taa.reset();
    for (let i = 0; i < 7; i++) await paint();
    const next = await paint({ environment: { exposure: 4 } });
    let error = 0;
    for (let i = 0; i < reference.resolved.length; i++) {
      const expected = reference.resolved[i] * 4;
      error += Math.abs(next.resolved[i] - expected);
    }
    check(error < 0.2, `History used the wrong pre-exposure ratio ${error}`);
    check(taa.inspect().preExposure === 4, "Missing exposure metadata");
  } finally {
    await destroy();
  }
}

export async function checkTemporalValidation(device: GPUDevice) {
  const { taa, record, destroy } = scene(device);
  const other = device.createTexture({
    size: [32, 32],
    format: "rg16float",
    usage: GPUTextureUsage.TEXTURE_BINDING,
  });
  const multisample = device.createTexture({
    size: [64, 64],
    format: "rgba16float",
    sampleCount: 4,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  try {
    const encoder = device.createCommandEncoder();
    const { color, inputs } = record(encoder);
    for (const invalid of [
      { preExposure: 0 },
      { preExposure: Infinity },
      { motion: other },
      { depth: inputs.motion },
      { jitter: [-0.51, 0] as const },
    ])
      await expectError(
        () => taa.resolve(encoder, color, { ...inputs, ...invalid }),
        RangeError,
        "Invalid inputs accepted",
      );
    await expectError(
      () => taa.resolve(encoder, multisample, inputs),
      RangeError,
      "MSAA scene accepted",
    );
    check(!taa.inspect().valid && taa.inspect().historyBytes === 0, "Allocated invalid history");
    taa.resolve(encoder, color, inputs);
    device.queue.submit([encoder.finish()]);
    check((await taa.readPixel(20, 20)).age === 1, "Recovery after invalid inputs failed");
  } finally {
    other.destroy();
    multisample.destroy();
    await destroy();
  }
}

export async function checkTemporalAgent(device: GPUDevice) {
  const left = scene(device);
  const right = scene(device);
  const catalog = new Catalog();
  const read = catalog.connect(["read"]);
  const debug = catalog.connect(["debug"]);
  const edit = catalog.connect(["write"]);
  const remove = catalog.install([
    ...taaOperations(left.taa),
    ...taaOperations(right.taa, "mirror.taa"),
  ]);
  const pixel = { x: 12, y: 42 };
  try {
    await left.paint();
    await right.paint();
    check((await read.invoke("taa.stats")).ok, "Read permission cannot access temporal metadata");
    check(!(await read.invoke("taa.sample", pixel)).ok, "History colors require debug permission");
    check(!(await debug.invoke("taa.reset")).ok, "Debug permission cannot reset history");
    check(
      !(await debug.invoke("taa.sample", { x: 0, y: 0.5 })).ok,
      "Non-integer pixel coordinates accepted",
    );
    const result = await debug.invoke("taa.sample", pixel);
    check(
      result.ok &&
        JSON.stringify(result.value) === JSON.stringify(await left.taa.readPixel(12, 42)),
      "Missing temporal pixel result",
    );
    check(
      (await edit.invoke("taa.reset")).ok && !left.taa.inspect().valid,
      "Write operation did not reset history",
    );
    check((await debug.invoke("mirror.taa.sample", pixel)).ok, "Independent view was also reset");
    remove();
    check(!(await read.invoke("taa.stats")).ok, "Uninstalled operations remained visible");
  } finally {
    await left.destroy();
    await right.destroy();
  }
}

export async function checkTemporalAbort(device: GPUDevice) {
  const { record, paint, destroy, taa } = scene(device);
  try {
    await paint();
    await paint();
    const frames = taa.inspect().frames;
    const reason = Error("Later pass failed");
    try {
      submitCommands(device, (encoder) => {
        const { color, inputs } = record(encoder);
        taa.resolve(encoder, color, inputs);
        throw reason;
      });
    } catch (error) {
      if (error !== reason) throw error;
    }
    check(
      !taa.inspect().valid && taa.inspect().lastReset === "aborted",
      "Unsubmitted frame entered history",
    );
    check(taa.inspect().frames === frames, "Aborted frame advanced temporal history");
    const result = await paint();
    check(
      change(result.raw, result.resolved) === 0 && taa.inspect().sinceReset === 1,
      "Stale history survived cancellation",
    );
  } finally {
    await destroy();
  }
}

export * from "./upscale.ts";
