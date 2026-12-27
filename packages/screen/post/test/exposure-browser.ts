import { Catalog } from "@crystal/agent";
import { submitCommands } from "@crystal/gpu";
import { type ExposureFrame, type PostOptions, PostProcessor } from "@crystal/post";
import { exposureOperations } from "@crystal/post/agent";
import { BudgetError, Memory } from "@crystal/resources";

function check(condition: boolean, message: string) {
  if (!condition) throw Error(message);
}

function close(value: number, expected: number, tolerance = 0.0002) {
  check(Math.abs(value - expected) <= tolerance, `Expected ${expected}, received ${value}`);
}

function clear(encoder: GPUCommandEncoder, view: GPUTextureView, level: number) {
  encoder
    .beginRenderPass({
      colorAttachments: [
        { view, loadOp: "clear", storeOp: "store", clearValue: [level, level, level, 1] },
      ],
    })
    .end();
}

function setup(device: GPUDevice) {
  const memory = new Memory();
  const post = new PostProcessor(device, "rgba8unorm", { hdr: true, memory });
  const target = device.createTexture({
    size: [16, 16],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const view = target.createView();
  const pixel = device.createBuffer({
    size: 4,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  function encode(
    encoder: GPUCommandEncoder,
    level: number,
    frame: ExposureFrame,
    settings: PostOptions = {},
  ) {
    clear(encoder, post.source(19, 11), level);
    post.render(encoder, view, settings, frame);
  }
  function paint(level: number, frame: ExposureFrame = {}, settings: PostOptions = {}, ui = false) {
    submitCommands(device, (encoder) => {
      encode(encoder, level, frame, settings);
      if (ui) clear(encoder, view, 1);
    });
  }
  async function red() {
    submitCommands(device, (encoder) => {
      encoder.copyTextureToBuffer(
        { texture: target, origin: [8, 8, 0] },
        { buffer: pixel },
        [1, 1],
      );
    });
    await pixel.mapAsync(GPUMapMode.READ);
    const value = new Uint8Array(pixel.getMappedRange())[0];
    pixel.unmap();
    return value;
  }
  async function dispose() {
    post.destroy();
    pixel.destroy();
    target.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Retained automatic exposure resources");
  }
  return { post, memory, encode, paint, red, view, dispose };
}

const settings = { min: 0.0625, max: 4, gray: 0.25, low: 0.1, high: 0.9 };

function chart(
  device: GPUDevice,
  encoder: GPUCommandEncoder,
  view: GPUTextureView,
  stripe?: number,
) {
  const level =
    stripe === undefined
      ? "select(select(0.5,16.0,x==9u),0.03125,x==0u)"
      : `select(0.125,0.5,((x+${stripe}u)%4u)<2u)`;
  const module = device.createShaderModule({
    code: `
    @vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
      return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.0-1.0,0,1);
    }
    @fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f {
      let x = u32(p.x);
      let level = ${level};
      return vec4f(vec3f(level), 1.0);
    }
  `,
  });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module },
    fragment: { module, targets: [{ format: "rgba16float" }] },
  });
  const pass = encoder.beginRenderPass({
    colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }],
  });
  pass.setPipeline(pipeline);
  pass.draw(3);
  pass.end();
}

export async function checkExposureHistogram(device: GPUDevice) {
  const { post, view, dispose } = setup(device);
  try {
    post.autoExposure(settings);
    submitCommands(device, (encoder) => {
      chart(device, encoder, post.source(10, 3));
      post.render(encoder, view);
    });
    const result = await post.readExposure();
    check(result.histogram.length === 64 && result.samples === 30, "Histogram dimensions changed");
    check(
      result.histogram[22] === 3 && result.histogram[30] === 24 && result.histogram[40] === 3,
      "Bad log-luminance bins",
    );
    close(result.logLuminance, -1);
    close(result.target, 0.5);
    close(result.exposure, 0.5);
    post.autoExposure({ ...settings, low: 0.05, high: 0.95 });
    submitCommands(device, (encoder) => post.render(encoder, view, {}, { reset: true }));
    close((await post.readExposure()).logLuminance, (-5 * 0.05 - 0.8 + 4 * 0.05) / 0.9);
    submitCommands(device, (encoder) => {
      clear(encoder, post.source(1025, 513), 0);
      post.render(encoder, view, {}, { reset: true });
    });
    const dark = await post.readExposure();
    check(
      dark.samples === 512 * 512 && dark.histogram[0] === dark.samples,
      "Metering grid exceeded its cap",
    );
    close(dark.exposure, settings.max);
    submitCommands(device, (encoder) => {
      clear(encoder, post.source(1, 1), 65504);
      post.render(encoder, view, {}, { reset: true });
    });
    const bright = await post.readExposure();
    check(
      bright.samples === 1 && bright.histogram[63] === 1,
      "High luminance escaped the histogram",
    );
    close(bright.exposure, settings.min);
  } finally {
    await dispose();
  }
}

export async function checkExposureResponse(device: GPUDevice) {
  const { post, paint, red, dispose } = setup(device);
  try {
    paint(0.25);
    const baseline = await red();
    post.autoExposure(settings);
    paint(0.25, { dt: 0 });
    close((await post.readExposure()).exposure, 1);
    paint(1, { dt: 0.25 });
    const darkened = 2 ** (-2 * (1 - Math.exp(-1)));
    close((await post.readExposure()).exposure, darkened);
    paint(0.0625, { dt: 1 });
    const lighter = 2 ** (Math.log2(darkened) * Math.exp(-1) + 2 * (1 - Math.exp(-1)));
    const current = await post.readExposure();
    close(current.exposure, lighter);
    paint(16, { dt: 0 });
    check(
      (await post.readExposure()).exposure === current.exposure,
      "Paused redraw advanced exposure",
    );
    post.lockExposure(true);
    paint(16, { dt: 10 });
    check((await post.readExposure()).exposure === current.exposure, "Locked exposure drifted");
    post.resetExposure();
    paint(1, { dt: 0 });
    close((await post.readExposure()).exposure, 0.25);
    close(await red(), baseline, 1);
    paint(2, { preExposure: 2, dt: 0.1 });
    close(await red(), baseline, 1);
    const value = await post.readExposure();
    close(value.target, 0.25);
    close(value.multiplier, 0.125);
    paint(2, { preExposure: 2 }, { bloom: 1, threshold: 1 });
    const glow = await red();
    check(glow > baseline + 5, "Bloom was metered or applied after exposure");
    paint(2, { preExposure: 2 }, { exposure: 0.5 });
    check((await red()) < baseline - 10, "Manual display exposure was dropped");
    paint(2, { preExposure: 2 }, {}, true);
    check((await red()) === 255, "Overlay was graded");
    close((await post.readExposure()).target, 0.25);
    post.lockExposure(false);
    for (let i = 0; i < 20; i++)
      paint(i % 2 === 0 ? 0.49976 : 0.50049, { dt: 0.1, reset: i === 0 });
    close((await post.readExposure()).exposure, 0.5, 0.001);
    post.autoExposure(false);
    paint(0.25);
    close(await red(), baseline, 0);
    check(post.inspect().passes.length === 1, "Exposure passes remained enabled");
  } finally {
    await dispose();
  }
}

export async function checkExposureAbort(device: GPUDevice) {
  const { post, paint, encode, dispose } = setup(device);
  try {
    post.autoExposure(settings);
    paint(0.25);
    const first = await post.readExposure();
    let aborted = false;
    try {
      submitCommands(device, (encoder) => {
        encode(encoder, 4, { reset: true });
        throw Error("Cancel frame");
      });
    } catch (error) {
      aborted = String(error).includes("Cancel frame");
    }
    check(aborted, "Expected interrupted frame");
    const after = await post.readExposure();
    check(
      first.frames === after.frames && first.exposure === after.exposure,
      "Dropped frame overwrote GPU history",
    );
    paint(0.5, { dt: 0 });
    close((await post.readExposure()).exposure, 0.5);
  } finally {
    await dispose();
  }
}

export async function checkExposureBudget(device: GPUDevice) {
  const { memory, post, paint, dispose } = setup(device);
  const sdr = new PostProcessor(device, "rgba8unorm");
  try {
    let invalid = false;
    try {
      sdr.autoExposure(settings);
    } catch (error) {
      invalid = error instanceof RangeError;
    }
    check(invalid, "Expected SDR metering rejection");
    paint(0.25);
    const before = memory.status().vram;
    const cap = memory.reserve("Other targets", { vram: before.limit - before.used });
    let rejected = false;
    try {
      post.autoExposure(settings);
    } catch (error) {
      rejected = error instanceof BudgetError;
    }
    check(rejected && !post.exposureStatus().enabled, "Failed activation retained a meter");
    paint(0.25);
    cap.release();
    post.autoExposure(settings);
    paint(0.25);
    const held = memory.status().vram;
    const pin = memory.reserve("Other targets", { vram: held.limit - held.used });
    check(
      await post.readExposure().then(
        () => false,
        (error) => error instanceof BudgetError,
      ),
      "Diagnostic skipped the budget",
    );
    rejected = false;
    try {
      paint(4, { reset: true }, { bloom: 1 });
    } catch (error) {
      rejected = error instanceof BudgetError;
    }
    check(rejected, "Expected bloom budget failure");
    pin.release();
    paint(0.5, { dt: 0 });
    close((await post.readExposure()).exposure, 0.5);
    post.autoExposure(false);
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === before.used, "Disabling exposure retained buffers");
    post.autoExposure(settings);
    paint(1, { dt: 0 });
    const read = post.readExposure();
    const blocked = post.readExposure().then(
      () => false,
      (e) => String(e).includes("in progress"),
    );
    post.destroy();
    check(await blocked, "Overlapping readback allocated another buffer");
    close((await read).exposure, 0.25);
  } finally {
    sdr.destroy();
    await dispose();
  }
}

export async function checkExposureAgent(device: GPUDevice) {
  const { post, paint, dispose } = setup(device);
  const catalog = new Catalog();
  const uninstall = catalog.install(exposureOperations(post, "view.exposure"));
  const observer = catalog.connect(["read"]),
    inspector = catalog.connect(["debug"]),
    control = catalog.connect(["write"]);
  try {
    check((await observer.invoke("view.exposure.stats")).ok, "Expected metering status");
    check(
      !(await observer.invoke("view.exposure.histogram")).ok,
      "Histogram requires debug permission",
    );
    check(
      !(await inspector.invoke("view.exposure.histogram")).ok,
      "Disabled diagnostics dispatched a readback",
    );
    check(!(await control.invoke("view.exposure.reset")).ok, "Disabled metering was reset");
    post.autoExposure(settings);
    paint(0.25);
    const snapshot = await inspector.invoke("view.exposure.histogram");
    check(
      snapshot.ok && JSON.stringify(snapshot.value).includes('"samples":209'),
      "Missing histogram data",
    );
    check(
      !(await inspector.invoke("view.exposure.lock", { locked: true })).ok,
      "Debug mutated metering",
    );
    check(
      !(await control.invoke("view.exposure.lock", { locked: 1 })).ok,
      "Invalid lock value accepted",
    );
    check(
      (await control.invoke("view.exposure.lock", { locked: true })).ok &&
        post.exposureStatus().locked,
      "Meter did not lock",
    );
    paint(1, { dt: 2 });
    close((await post.readExposure()).exposure, 1);
    check((await control.invoke("view.exposure.reset")).ok, "Reset failed");
    paint(1, { dt: 0 });
    close((await post.readExposure()).exposure, 0.25);
    uninstall();
    check(!(await observer.invoke("view.exposure.stats")).ok, "Meter retained Agent operations");
  } finally {
    await dispose();
  }
}

export async function checkExposureStripes(device: GPUDevice) {
  const { post, view, dispose } = setup(device);
  try {
    post.autoExposure({ ...settings, low: 0, high: 1 });
    for (const phase of [1, 3, 2, 0]) {
      submitCommands(device, (encoder) => {
        chart(device, encoder, post.source(2048, 32), phase);
        post.render(encoder, view, {}, { reset: true });
      });
      const value = await post.readExposure();
      close(value.logLuminance, -2, 0.01);
      close(value.exposure, 1, 0.01);
    }
  } finally {
    await dispose();
  }
}

export async function checkExposureToggle(device: GPUDevice) {
  const { memory, post, paint, dispose } = setup(device);
  try {
    const glow = { bloom: 0.1 };
    paint(0.25, {}, glow);
    const plain = post.inspect(),
      base = memory.status();
    for (let i = 0; i < 3; i++) {
      post.autoExposure(settings);
      const status = post.exposureStatus();
      check(
        status.enabled && status.options.gray === 0.25 && status.vram === 592 && status.ram === 48,
        "Incorrect active buffer budget",
      );
      check(
        await post.readExposure().then(
          () => false,
          (e) => String(e).includes("Submit"),
        ),
        "Read uninitialized exposure",
      );
      paint(0.25, { dt: 0 }, glow);
      const enabled = post.inspect();
      check(
        enabled.passes.join(",") ===
          ["Exposure histogram", "Eye adaptation", ...plain.passes].join(","),
        "Missing timed metering passes",
      );
      check(
        enabled.transients.slots[0].first === 2 &&
          enabled.transients.vram === plain.transients.vram,
        "Metering invalidated the bloom graph",
      );
      for (let frame = 0; frame < 12; frame++) paint(1, { dt: 1 / 48 }, glow);
      close((await post.readExposure()).exposure, 2 ** (-2 * (1 - Math.exp(-1))));
      post.autoExposure(false);
      await device.queue.onSubmittedWorkDone();
      const after = memory.status();
      check(
        base.ram.used === after.ram.used && base.vram.used === after.vram.used,
        "Meter retained RAM or VRAM after disabling",
      );
      check(
        post.inspect().passes.join(",") === plain.passes.join(","),
        "Meter off altered the bloom plan",
      );
    }
  } finally {
    await dispose();
  }
}
