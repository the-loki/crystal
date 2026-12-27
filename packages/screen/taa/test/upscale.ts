import { Catalog } from "@crystal/agent";
import { submitCommands } from "@crystal/gpu";
import { tracePasses } from "@crystal/graph";
import type { Frame } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { TemporalUpscaler } from "@crystal/taa";
import { taaOperations } from "@crystal/taa/agent";
import { check, matrix, scene } from "./scene.ts";

type Options = {
  width?: number;
  height?: number;
  reactive?: GPUTexture;
  motionReady?: boolean;
};

function setup(device: GPUDevice, memory = new Memory()) {
  const test = scene(device);
  const tsr = new TemporalUpscaler(device, { memory });
  const { post, target } = test;
  function record(encoder: GPUCommandEncoder, frame: Partial<Frame> = {}, options: Options = {}) {
    const w = frame.width ?? 32,
      h = frame.height ?? 32;
    const { width = 64, height = 64, reactive } = options;
    const view = tsr.source(w, h);
    const color = tsr.sourceTexture();
    const jitter = tsr.jitter(w, h, width, height);
    const { inputs } = test.record(
      encoder,
      { width: w, height: h, jitter, ...frame },
      { view, color },
    );
    post.source(width, height);
    tsr.resolveTo(
      encoder,
      color,
      options.motionReady ? { ...inputs, reset: false } : inputs,
      post.sourceTexture(),
      reactive ? { reactive } : {},
    );
    post.render(encoder, target.createView());
  }
  function draw(frame?: Partial<Frame>, options?: Options) {
    submitCommands(device, (encoder) => record(encoder, frame, options));
  }
  async function destroy() {
    tsr.destroy();
    tsr.destroy();
    await test.destroy();
    check(memory.status().count === 0, "Temporal super resolution retained memory");
  }
  return { ...test, tsr, draw, record, memory, destroy };
}

function readDisplay(device: GPUDevice, target: GPUTexture) {
  const buffer = device.createBuffer({
    size: 64 * 64 * 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  return {
    async read() {
      submitCommands(device, (encoder) =>
        encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow: 256 }, [64, 64]),
      );
      await buffer.mapAsync(GPUMapMode.READ);
      const data = new Uint8Array(buffer.getMappedRange()).filter((_, i) => i % 4 === 0);
      buffer.unmap();
      return data;
    },
    destroy: () => buffer.destroy(),
  };
}

function reference() {
  const result = new Uint8Array(4096);
  for (let y = 10; y < 54; y++)
    for (let x = 8; x < 56; x++) {
      let hits = 0;
      for (let i = 0; i < 16; i++)
        for (let j = 0; j < 16; j++) {
          if ((x - 8 + (i + 0.5) / 16) * 44 <= (y - 10 + (j + 0.5) / 16) * 48) hits++;
        }
      const c = (2 * hits) / 256;
      const mapped = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
      result[64 * y + x] = Math.round(
        255 * (mapped <= 0.0031308 ? 12.92 * mapped : 1.055 * mapped ** (1 / 2.4) - 0.055),
      );
    }
  return result;
}

function difference(a: Uint8Array, b: Uint8Array) {
  return a.reduce((sum, c, i) => sum + Math.abs(c - b[i]), 0);
}

export async function checkTSRReconstruction(device: GPUDevice) {
  const { tsr, post, target, draw, destroy } = setup(device);
  const baseline = scene(device);
  const display = readDisplay(device, target);
  const phases = new Set<string>();
  try {
    submitCommands(device, (encoder) => {
      baseline.record(encoder, { width: 32, height: 32, jitter: [0, 0] });
      baseline.post.render(encoder, target.createView(), { upscale: true });
    });
    const expected = reference();
    const spatial = difference(expected, await display.read());
    const first = tsr.jitter(32, 32, 64, 64).join();
    for (let n = 0; n < 32; n++) {
      const offset = tsr.jitter(32, 32, 64, 64).join();
      check(
        offset === tsr.jitter(32, 32, 64, 64).join(),
        "Inspecting jitter advanced the sequence",
      );
      phases.add(offset);
      draw();
    }
    check(
      phases.size === 32 && first === tsr.jitter(32, 32, 64, 64).join(),
      "Unexpected 2x jitter sequence",
    );
    let previous = await display.read(),
      error = 0,
      variation = 0;
    for (let n = 0; n < 32; n++) {
      draw();
      const current = await display.read();
      variation += difference(current, previous);
      error += difference(expected, current);
      previous = current;
    }
    error /= 32;
    variation /= 32;
    console.log("TSR 32 to 64", JSON.stringify({ spatial, error, variation }));
    check(
      error < spatial * 0.4 && variation < spatial * 0.05,
      "Fine edges did not improve over spatial upscaling",
    );
    const pixel = await tsr.readPixel(18, 42);
    check(pixel.color[0] > 1.99 && pixel.age > 1, "HDR radiance or history was lost");
    check(
      post.sourceTexture().width === 64 && tsr.sourceTexture().width === 32,
      "Unexpected output size",
    );
  } finally {
    display.destroy();
    await baseline.destroy();
    await destroy();
  }
}

export async function checkTSRMotion(device: GPUDevice) {
  const { tsr, square, draw, destroy } = setup(device);
  const ground = matrix(0, 0, 0.25);
  ground[0] = ground[5] = 5;
  const back = {
    mesh: square,
    instances: [{ model: ground, motionId: "back", tint: [0, 0, 1] as const, emissive: 1 }],
  };
  function pose(x: number, y: number) {
    return {
      batches: [
        back,
        {
          mesh: square,
          instances: [{ model: matrix(x, y, 0.75), motionId: "front", emissive: 3 }],
        },
      ],
    };
  }
  try {
    for (let i = 0; i < 20; i++) draw(pose(-0.25, 0));
    draw(pose(0.25, 0.125));
    const revealed = await tsr.readPixel(24, 32);
    check(
      revealed.age === 1 && revealed.color[0] === 0 && revealed.color[2] === 1,
      "A departing object left a trail",
    );
    const tracked = await tsr.readPixel(44, 24);
    check(tracked.age > 1 && tracked.color[0] === 3, "Velocity was not scaled to the output grid");
    const camera = { position: [-0.25, -0.25, -1], viewProjection: matrix(0.25, 0.25) } as const;
    draw({ ...pose(0.25, 0.125), camera });
    check((await tsr.readPixel(51, 16)).age > 1, "Camera movement lost object correspondence");
    draw({ camera, batches: [back] });
    const gone = await tsr.readPixel(51, 16);
    check(gone.age === 1 && gone.color[0] === 0, "Removed geometry retained stale history");
    draw({ ...pose(0.25, 0.125), resetHistory: true });
    check(
      tsr.inspect().lastReset === "renderer" && (await tsr.readPixel(42, 24)).age === 1,
      "Cut did not reset history",
    );
    draw({ ...pose(0.25, 0.125), environment: { exposure: 4 } });
    check((await tsr.readPixel(42, 24)).color[0] === 12, "History ignored pre-exposure");
  } finally {
    await destroy();
  }
}

export async function checkTSRReactive(device: GPUDevice) {
  const { tsr, draw, destroy } = setup(device);
  const reactive = device.createTexture({
    size: [32, 32],
    format: "r8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const catalog = new Catalog();
  const remove = catalog.install(taaOperations(tsr, "view.tsr"));
  try {
    device.queue.writeTexture(
      { texture: reactive },
      new Uint8Array(32 * 32).fill(255, 32 * 16),
      { bytesPerRow: 32 },
      [32, 32],
    );
    for (let i = 0; i < 16; i++) draw();
    draw({}, { reactive });
    const lower = await tsr.readPixel(18, 42),
      upper = await tsr.readPixel(16, 26);
    check(
      lower.age === 1 && upper.age > 1 && tsr.inspect().reactive,
      "Reactive mask failed to isolate history rejection",
    );
    const read = catalog.connect(["read"]),
      debug = catalog.connect(["debug"]),
      edit = catalog.connect(["write"]);
    check(
      (await read.invoke("view.tsr.stats")).ok && !(await read.invoke("view.tsr.reset")).ok,
      "TSR permissions do not match",
    );
    check(
      (await debug.invoke("view.tsr.sample", { x: 62, y: 62 })).ok,
      "Cannot inspect full-resolution history",
    );
    check(
      (await edit.invoke("view.tsr.reset")).ok && !tsr.inspect().valid,
      "Cannot reset temporal upscaling",
    );
    draw();
    check(
      !tsr.inspect().reactive && (await tsr.readPixel(18, 42)).age === 1,
      "Reset or mask removal left stale data",
    );
  } finally {
    remove();
    reactive.destroy();
    await destroy();
  }
}

function expectFailure(run: () => unknown, kind: new (message?: string) => Error) {
  try {
    run();
  } catch (error) {
    if (error instanceof kind) return;
    throw error;
  }
  throw Error("Invalid temporal frame was accepted");
}

export async function checkTSRResize(device: GPUDevice) {
  const { tsr, draw, record, destroy } = setup(device);
  const output = { width: 67, height: 45 };
  const input = { width: 33, height: 23 };
  try {
    draw(input, output);
    for (let n = 1; n < tsr.inspect().phaseCount; n++) draw(input, output);
    const before = tsr.inspect();
    check(
      before.historyBytes === 67 * 45 * 24 &&
        before.sourceBytes === 33 * 23 * 8 &&
        before.renderHeight === 23,
      "Odd-sized history mismatch",
    );
    check((await tsr.readPixel(66, 44)).age > 1, "Bottom-right history texel was lost");
    draw({ width: 42, height: 28 }, output);
    check(
      tsr.inspect().inputChange === "reset" && tsr.inspect().sinceReset === 1,
      "Renderer reset ignored while changing scale",
    );
    for (let i = 0; i < 6; i++) draw({ width: 42, height: 28 }, output);
    draw(input, { ...output, motionReady: true });
    check(
      tsr.inspect().inputChange === "reproject" && (await tsr.readPixel(14, 30)).age > 1,
      "Valid cross-scale motion discarded",
    );
    draw({ width: 1, height: 1 }, { width: 1, height: 1 });
    check(
      tsr.inspect().lastReset === "resize" && (await tsr.readPixel(0, 0)).age === 1,
      "Output resize retained history",
    );
    const reason = Error("Post failed");
    const frames = tsr.inspect().frames;
    try {
      submitCommands(device, (encoder) => {
        record(encoder);
        throw reason;
      });
    } catch (error) {
      if (error !== reason) throw error;
    }
    check(
      tsr.inspect().frames === frames &&
        !tsr.inspect().valid &&
        tsr.inspect().lastReset === "aborted",
      "Unsubmitted history survived",
    );
    draw();
    check((await tsr.readPixel(3, 4)).age === 1, "Cancelled view reused stale data");
  } finally {
    await destroy();
  }
}

export async function checkTSRBudget(device: GPUDevice) {
  const { tsr, draw, record, memory, destroy } = setup(device, new Memory({ vram: 110000 }));
  try {
    expectFailure(() => tsr.sourceTexture(), Error);
    expectFailure(() => tsr.source(0, 5), RangeError);
    expectFailure(() => tsr.jitter(32, 32, 63, 20), RangeError);
    expectFailure(() => tsr.jitter(32, 32, 96, 56), RangeError);
    const view = tsr.source(32, 32);
    check(tsr.source(32, 32) === view, "Stable source views were recreated");
    const color = tsr.sourceTexture();
    const usage =
      GPUTextureUsage.RENDER_ATTACHMENT |
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_SRC |
      GPUTextureUsage.COPY_DST;
    check((color.usage & usage) === usage, "Low-resolution source cannot be shared");
    draw();
    const budget = memory.status().vram.used;
    check(budget === 64 * 64 * 24 + 32 * 32 * 8 + 16, "Unexpected TSR resource count");
    expectFailure(() => tsr.source(128, 128), BudgetError);
    check(
      tsr.sourceTexture() === color && memory.status().vram.used === budget,
      "Failed allocation displaced the old source",
    );
    const encoder = device.createCommandEncoder();
    expectFailure(() => record(encoder, {}, { width: 128, height: 128 }), BudgetError);
    device.queue.submit([encoder.finish()]);
    check(
      !tsr.inspect().valid && memory.status().vram.used === budget,
      "Oversized history was retained",
    );
    draw();
    const pending = tsr.readPixel(6, 5);
    tsr.destroy();
    check(
      memory.status().vram.pending >= budget,
      "Released GPU resources before the queue drained",
    );
    check((await pending).age === 1, "Destroy interrupted an in-flight sample");
    expectFailure(() => tsr.source(32, 32), Error);
    check(tsr.inspect().sourceBytes === 0, "Source survived destroy");
  } finally {
    await destroy();
  }
}

export async function checkTSRThinFeature(device: GPUDevice) {
  const { tsr, square, draw, destroy } = setup(device);
  const depth = 2 ** -28;
  const line = matrix((20.5 - 32) / 32, 0, depth);
  line[0] = 1 / 16;
  line[5] = 2;
  const frame = {
    batches: [{ mesh: square, instances: [{ motionId: "line", model: line, emissive: 2 }] }],
  };
  try {
    for (let n = 0; n < 32; n++) draw(frame);
    let hits = 0,
      edge = 0;
    for (let n = 0; n < 32; n++) {
      draw(frame);
      const sample = await tsr.readPixel(20, 30);
      if (sample.color[0] > 1.5) {
        hits++;
        check(sample.depth === depth, "Thin-line tracking changed the public depth");
      }
      edge += (await tsr.readPixel(21, 30)).color[0];
    }
    console.log("TSR thin line", JSON.stringify({ hits, edge }));
    check(
      hits >= 28 && edge < 5,
      "A static one-pixel line flickered or spread across output pixels",
    );
    draw({ batches: [] });
    draw({ batches: [] });
    check((await tsr.readPixel(20, 30)).color[0] === 0, "Subpixel retention left a trail");
  } finally {
    await destroy();
  }
}

export async function checkTSRExternal(device: GPUDevice) {
  const external = scene(device);
  const memory = new Memory();
  const tsr = new TemporalUpscaler(device, { memory });
  const mask = device.createTexture({
    size: [31, 31],
    format: "r8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING,
  });
  const output = device.createTexture({
    size: [64, 64],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const passNames: string[] = [];
  try {
    submitCommands(device, (encoder) => {
      const { color, inputs } = external.record(encoder, {
        width: 32,
        height: 32,
        jitter: tsr.jitter(32, 32, 64, 64),
      });
      expectFailure(() => tsr.resolveTo(encoder, color, inputs, color), RangeError);
      expectFailure(() => tsr.resolveTo(encoder, color, inputs, external.target), RangeError);
      for (const reactive of [mask, color]) {
        expectFailure(
          () => tsr.resolveTo(encoder, color, inputs, output, { reactive }),
          RangeError,
        );
      }
      check(
        !tsr.inspect().valid && tsr.inspect().historyBytes === 0,
        "Invalid inputs allocated history",
      );
      tracePasses(
        () => {},
        () => tsr.resolveTo(encoder, color, inputs, output),
        {
          encoder,
          write(name) {
            passNames.push(name);
            return undefined;
          },
        },
      );
    });
    check(passNames.join() === "TSR reconstruct", "Missing or repeated GPU timing marker");
    check(
      tsr.inspect().sourceBytes === 0 && tsr.inspect().width === 64,
      "External input was allocated twice",
    );
    check((await tsr.readPixel(20, 42)).color[0] === 2, "Borrowed scene did not accumulate");
    tsr.destroy();
    submitCommands(device, (encoder) => {
      for (const texture of [output, external.post.sourceTexture()]) {
        encoder
          .beginRenderPass({
            colorAttachments: [{ view: texture.createView(), loadOp: "clear", storeOp: "store" }],
          })
          .end();
      }
    });
  } finally {
    tsr.destroy();
    output.destroy();
    mask.destroy();
    await external.destroy();
  }
  check(memory.status().count === 0, "External-source upscaler leaked history");
}
export async function checkReverseTemporal(device: GPUDevice) {
  const { taa, square, record, destroy } = scene(device);
  const tsr = new TemporalUpscaler(device);
  const near = 2 ** -27;
  const far = 2 ** -28;
  function frame(z?: number) {
    const background = matrix(0, 0, far);
    background[0] = background[5] = 5;
    const batches = [
      { mesh: square, instances: [{ model: background, motionId: "back", emissive: 1 }] },
    ];
    if (z)
      batches.push({
        mesh: square,
        instances: [{ model: matrix(0, 0, z), motionId: "front", emissive: 3 }],
      });
    submitCommands(device, (encoder) => {
      const { color, inputs } = record(encoder, { batches, jitter: [0, 0] });
      // The two views borrow the same scene before TAA writes back.
      tsr.source(64, 64);
      tsr.resolveTo(encoder, color, inputs, tsr.sourceTexture());
      taa.resolve(encoder, color, inputs);
    });
  }
  try {
    frame(near);
    frame(near);
    for (const view of [taa, tsr]) {
      const center = await view.readPixel(32, 32);
      check(
        center.age > 1 && center.depth === near && center.color[0] === 3,
        "Distant reverse foreground was lost",
      );
      check(
        (await view.readPixel(23, 32)).depth === near,
        "Reverse depth selected the far neighbor",
      );
    }
    frame();
    for (const view of [taa, tsr]) {
      const back = await view.readPixel(32, 32);
      check(
        back.age === 1 && back.depth === far && back.color[0] === 1,
        "Distinct far layers shared temporal history",
      );
    }
  } finally {
    tsr.destroy();
    await destroy();
  }
}

function ribbon(angle: number, x: number, y: number, z: number) {
  const m = matrix((x + 0.5 - 32) / 32, (32 - y - 0.5) / 32, z);
  const t = (angle * Math.PI) / 180;
  m[0] = Math.cos(t) / 16;
  m[1] = Math.sin(t) / 16;
  m[4] = -Math.sin(t) * 3;
  m[5] = Math.cos(t) * 3;
  return m;
}

async function measureLine(test: ReturnType<typeof setup>, angle: number, x = 20, size = 32) {
  const { draw, tsr, square } = test;
  const model = ribbon(angle, x, 30, 2 ** -28);
  const frame = {
    width: size,
    height: size,
    batches: [{ mesh: square, instances: [{ motionId: "line", model, emissive: 2 }] }],
  };
  const theta = (angle * Math.PI) / 180;
  const u = x + Math.round(2 * Math.cos(theta));
  const v = 30 - Math.round(2 * Math.sin(theta));
  const diagonal = angle === 45 || angle === 135;
  tsr.reset();
  for (let i = 0; i < 32; i++) draw(frame);
  let hits = 0,
    edge = 0,
    adjacent = 0;
  for (let i = 0; i < 32; i++) {
    draw(frame);
    const sample = await tsr.readPixel(x, 30);
    if (sample.color[0] > 1.5) hits++;
    edge += (await tsr.readPixel(u, v)).color[0];
    if (diagonal) adjacent += (await tsr.readPixel(x + 1, 30)).color[0];
  }
  draw({ ...frame, batches: [] });
  draw({ ...frame, batches: [] });
  check((await tsr.readPixel(x, 30)).color[0] === 0, "A deleted ribbon survived a second frame");
  const required = size === 32 ? (diagonal ? 32 : 30) : 24;
  check(hits >= required && edge < 5, `Thin line at ${angle} degrees flickered or spread`);
  if (diagonal) check(adjacent / 32 < 0.95, "Diagonal line overfilled neighboring pixels");
  return { angle, x, size, hits };
}

export async function checkTSRLineAngles(device: GPUDevice) {
  const test = setup(device);
  try {
    const scores = [];
    for (const angle of [15, 30, 40, 44, 45, 46, 60, 75, 90, 135, 150]) {
      scores.push(await measureLine(test, angle));
    }
    for (const angle of [45, 135]) {
      scores.push(await measureLine(test, angle, 21));
      scores.push(await measureLine(test, angle, 20, 37));
    }
    console.log("TSR angled lines", JSON.stringify(scores));
  } finally {
    await test.destroy();
  }
}

export async function checkTSRLineRejection(device: GPUDevice) {
  const { tsr, draw, square, destroy } = setup(device);
  const reactive = device.createTexture({
    size: [32, 32],
    format: "r8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const jitter = [0, 0] as const;
  const line = (x: number) => ({
    mesh: square,
    instances: [{ motionId: "wire", model: ribbon(45, x, 30, 2 ** -28), emissive: 2 }],
  });
  const front = {
    mesh: square,
    instances: [
      {
        model: matrix(-0.35, 0, 2 ** -27),
        motionId: "cover",
        tint: [0, 0, 1] as const,
        emissive: 1,
      },
    ],
  };
  const still = { batches: [line(20)], jitter };
  try {
    device.queue.writeTexture(
      { texture: reactive },
      new Uint8Array(32 * 32).fill(255),
      { bytesPerRow: 32 },
      [32, 32],
    );
    for (let n = 0; n < 8; n++) draw(still);
    const ready = await tsr.readPixel(20, 30);
    check(ready.color[0] > 1.8 && ready.age > 1, "Stationary diagonal lost coverage");
    draw({ batches: [], jitter }, { reactive });
    check((await tsr.readPixel(20, 30)).color[0] === 0, "Reactive mask retained a diagonal");
    draw(still);
    draw(still);
    draw({ batches: [line(20), front], jitter });
    const occluded = await tsr.readPixel(20, 30);
    check(
      occluded.color[0] === 0 && occluded.color[2] === 1,
      "A line bled through a nearer surface",
    );
    draw(still);
    draw(still);
    for (const x of [28, 36, 44, 52]) {
      draw({ batches: [line(x)], jitter });
      const sample = await tsr.readPixel(x, 30);
      check(sample.color[0] > 1, "A moving line vanished");
      check((await tsr.readPixel(x - 16, 30)).color[0] === 0, "A moving line left a trail");
    }
  } finally {
    reactive.destroy();
    await destroy();
  }
}

export async function checkTSRNativeCoverage(device: GPUDevice) {
  const { tsr, square, draw, destroy } = setup(device);
  const background = matrix(0, 0, 0.25);
  background[0] = background[5] = 8;
  const back = {
    mesh: square,
    instances: [{ model: background, motionId: "back", tint: [0, 0, 1] as const, emissive: 1 }],
  };
  const native = { width: 64, height: 64 };
  const wire = (x: number) => ({
    mesh: square,
    instances: [{ model: ribbon(0, x, 30, 0.75), motionId: "wire", emissive: 1 }],
  });
  const sample = async (x: number) => (await tsr.readPixel(x, 30)).color[0];
  try {
    for (const speed of [0, 0.5, 1]) {
      tsr.reset();
      let error = 0,
        variation = 0,
        last = 0,
        spill = 0;
      for (let i = 0; i < 32; i++) {
        const center = 16.375 + i * speed;
        draw({ ...native, batches: [back, wire(center)] });
        if (i < 16) continue;
        // A unit-width vertical line overlaps at most two output pixels.
        const x = Math.floor(center),
          coverage = center - x;
        const left = await sample(x);
        const right = await sample(x + 1);
        error += Math.abs(left - (1 - coverage)) + Math.abs(right - coverage);
        if (i > 16) variation += Math.abs(left + right - last);
        last = left + right;
        spill += await sample(x - 1);
      }
      console.log(
        "TSR native wire",
        JSON.stringify({ speed, error: error / 16, variation: variation / 15, spill }),
      );
      const fractional = !Number.isInteger(speed);
      check(
        error / 16 < (fractional ? 0.36 : 0.15) && variation / 15 < (fractional ? 0.32 : 0.1),
        "Native TSR changed a shifted wire's coverage",
      );
      check(spill < 0.05, "A native wire stained a neighboring pixel");
    }
    const jitter = [0, 0] as const;
    draw({ ...native, batches: [back], jitter });
    draw({ ...native, batches: [back, wire(20)], jitter });
    check((await sample(20)) === 1, "Old background leaked through a new foreground wire");
    draw({ ...native, batches: [back], jitter });
    check((await sample(20)) === 0, "Removed native wire left a trail");
  } finally {
    await destroy();
  }
}

export async function checkTSRNativeLayers(device: GPUDevice) {
  const { tsr, square, draw, destroy } = setup(device);
  const background = matrix(0, 0, 0.25);
  background[0] = background[5] = 8;
  const frame = {
    width: 64,
    height: 64,
    batches: [
      {
        mesh: square,
        instances: [
          { model: background, motionId: "back", tint: [0, 0, 1] as const, emissive: 1 },
          {
            model: ribbon(0, 20.375, 30, 0.5),
            motionId: "wire",
            tint: [1, 0, 0] as const,
            emissive: 4,
          },
          {
            model: ribbon(0, 18.375, 30, 0.75),
            motionId: "post",
            tint: [0, 1, 0] as const,
            emissive: 1,
          },
        ],
      },
    ],
  };
  try {
    for (const exposure of [0.25, 4]) {
      tsr.reset();
      draw({ ...frame, jitter: [0, 0] });
      check((await tsr.readPixel(20, 30)).color[0] === 4, "Missing HDR wire");
      // Both lines shift right, changing the closest depth in the footprint.
      draw({ ...frame, jitter: [0.375, 0], environment: { exposure } });
      const { color, age } = await tsr.readPixel(20, 30);
      check(
        age === 2 && color[0] === 2 * exposure && color[1] === 0 && color[2] === exposure / 2,
        "Jitter at an adjacent depth edge lost pre-exposed coverage",
      );
    }
  } finally {
    await destroy();
  }
}
