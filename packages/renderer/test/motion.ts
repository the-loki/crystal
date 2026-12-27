import { type Batch, type Frame, Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";

function check(value: boolean, message: string) {
  if (!value) throw Error(message);
}

function matrix(x = 0, y = 0, z = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

const square = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [0.25 * x, 0.25 * y, 0, 0, 0, -1, 0, 0, 1, 1, 1, 1]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};

function half(bits: number) {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 31;
  const mantissa = bits & 1023;
  if (exponent === 31) return Number.NaN;
  return sign * (exponent ? (1024 + mantissa) * 2 ** (exponent - 25) : mantissa * 2 ** -24);
}

async function inspect(device: GPUDevice, texture: GPUTexture, aspect: GPUTextureAspect) {
  const { width, height } = texture;
  const bytesPerRow = Math.ceil(width / 64) * 256;
  const buffer = device.createBuffer({
    size: height * bytesPerRow,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture, aspect }, { buffer, bytesPerRow }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    return buffer.getMappedRange().slice(0);
  } finally {
    buffer.destroy();
  }
}

function stage(device: GPUDevice, memory = new Memory()) {
  const renderer = new Renderer(device, "rgba16float", { motion: true, memory, shadowSize: 16 });
  const mesh = renderer.createMesh(square);
  function draw(batches: readonly Batch[], override: Partial<Frame> = {}) {
    const frame: Frame = {
      width: 64,
      height: 64,
      camera: { viewProjection: matrix(), position: [0, 0, -1] },
      batches,
      ...override,
    };
    const target = device.createTexture({
      format: "rgba16float",
      size: [frame.width, frame.height],
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    try {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), frame);
      device.queue.submit([encoder.finish()]);
      return renderer.temporalInputs();
    } finally {
      target.destroy();
    }
  }
  async function read(batches: readonly Batch[], override: Partial<Frame> = {}) {
    const inputs = draw(batches, override);
    const { depth, motion } = inputs;
    check(
      depth.format === "depth32float" && motion.format === "rg16float",
      "Wrong temporal formats",
    );
    check(
      depth.sampleCount === 1 && motion.sampleCount === 1,
      "Temporal buffers must be single sampled",
    );
    check(depth.width === motion.width && depth.height === motion.height, "Temporal sizes differ");
    const z = new Float32Array(await inspect(device, depth, "depth-only"));
    const velocity = new Uint16Array(await inspect(device, motion, "all"));
    return {
      ...inputs,
      pixel(x: number, y: number, expectedDepth: number, dx: number, dy: number) {
        const i = y * Math.ceil(depth.width / 64) * 64 + x;
        const vx = half(velocity[2 * i]);
        const vy = half(velocity[2 * i + 1]);
        check(Math.abs(z[i] - expectedDepth) < 1e-5, `Wrong depth at ${x},${y}: ${z[i]}`);
        check(
          Math.abs(dx - vx) < 0.02 && Math.abs(dy - vy) < 0.02,
          `Expected ${dx},${dy} at ${x},${y}, received ${vx},${vy}`,
        );
      },
    };
  }
  async function destroy() {
    renderer.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Motion resources leaked");
  }
  return { renderer, mesh, read, draw, destroy };
}

export async function checkMotion(device: GPUDevice) {
  const { renderer, mesh, read, destroy } = stage(device);
  const item = { model: matrix(0, 0, 0.375) };
  const batch = { mesh, instances: [item], revision: 0 };
  try {
    const first = await read([batch]);
    check(first.reset, "First frame did not reset history");
    first.pixel(32, 32, 0.375, 0, 0);
    first.pixel(0, 0, 0, 0, 0);
    const camera = { position: [0.125, 0.25, -1], viewProjection: matrix(-0.125, -0.25) } as const;
    const moved = await read([batch], { camera, jitter: [0.25, -0.375] });
    check(!moved.reset, "Unexpected camera reset");
    moved.pixel(28, 40, 0.375, 4, -8);
    check((await renderer.readStats()).uploadedBytes === 0, "Static motion uploaded again");
    const stationary = await read([batch], { camera, jitter: [-0.25, 0.375] });
    stationary.pixel(28, 40, 0.375, 0, 0);
    check(stationary.jitter.join(",") === "-0.25,0.375", "Jitter metadata mismatch");
    item.model[12] = 0.25;
    item.model[13] = 0.125;
    batch.revision++;
    const animated = await read([batch], { camera, jitter: [0.5, 0.5] });
    animated.pixel(36, 36, 0.375, -8, 4);
    const still = await read([batch], { camera });
    still.pixel(36, 36, 0.375, 0, 0);
    const cut = await read([batch], { resetHistory: true, environment: { exposure: 1.25 } });
    check(cut.reset && cut.preExposure === 1.25, "Cut or exposure not reported");
    cut.pixel(40, 28, 0.375, 0, 0);
    const resized = await read([batch], { width: 40, height: 32, camera });
    check(
      resized.reset && resized.depth.width === 40 && resized.motion.height === 32,
      "Resize did not reset",
    );
    resized.pixel(22, 18, 0.375, 0, 0);
  } finally {
    await destroy();
  }
}

export async function checkMotionIdentity(device: GPUDevice) {
  const { renderer, mesh, read, destroy } = stage(device);
  const item = (motionId: string, x: number) => ({ motionId, model: matrix(x, 0, 0.25) });
  try {
    await read([{ mesh, instances: [item("a", -0.5), item("b", 0.5)] }]);
    const split = await read([
      { mesh, instances: [] },
      { mesh, instances: [item("b", 0.375)] },
      { mesh, instances: [item("a", -0.25)] },
    ]);
    split.pixel(44, 32, 0.25, 4, 0);
    split.pixel(24, 32, 0.25, -8, 0);
    const swapped = await read([
      { mesh, instances: [item("c", 0), item("a", -0.5), item("b", 0.5)] },
    ]);
    swapped.pixel(32, 32, 0.25, 0, 0);
    swapped.pixel(16, 32, 0.25, 8, 0);
    swapped.pixel(48, 32, 0.25, -4, 0);
    const newMesh = renderer.createMesh(square);
    const replaced = await read([{ mesh: newMesh, instances: [item("c", 0.125)] }]);
    replaced.pixel(36, 32, 0.25, 0, 0);
    const returned = await read([{ mesh, instances: [item("c", -0.125)] }]);
    returned.pixel(28, 32, 0.25, 0, 0);
    const unnamed = await read([{ mesh, instances: [{ model: matrix(0.125, 0, 0.75) }] }]);
    unnamed.pixel(36, 32, 0.75, 0, 0);
    const changed = await read([{ mesh, instances: [{ model: matrix(0, 0, 0.75) }] }]);
    changed.pixel(32, 32, 0.75, 0, 0);
  } finally {
    await destroy();
  }
}

function perspective(x: number, y: number, yaw = 0) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const viewProjection = new Float32Array([
    c,
    0,
    0.5 * s,
    -s,
    0,
    1,
    0,
    0,
    -s,
    0,
    0.5 * c,
    -c,
    -x * c,
    -y,
    0.75 - 0.5 * x * s,
    x * s,
  ]);
  return { viewProjection, position: [x, y, 0] } as const;
}

export async function checkMotionPerspective(device: GPUDevice) {
  const { mesh, read, destroy } = stage(device);
  const item = { model: matrix(0, 0, -1) };
  const batches = [{ mesh, instances: [item] }];
  try {
    await read(batches, { camera: perspective(0, 0), jitter: [0.375, -0.375] });
    item.model[12] = 0.125;
    item.model[13] = 0.0625;
    const moved = await read(batches, {
      camera: perspective(0.25, -0.125),
      jitter: [-0.375, 0.25],
    });
    moved.pixel(28, 26, 0.25, 4, 6);
    moved.pixel(4, 4, 0, 0, 0);
    const rotation = await read([], { camera: perspective(0, 0, Math.atan(0.125)) });
    rotation.pixel(32, 32, 0, -3.993, 0);
    const reset = await read([], { camera: perspective(0, 0), resetHistory: true });
    reset.pixel(32, 32, 0, 0, 0);
    const edge = [{ mesh, instances: [{ model: matrix(0.375 / 32, 0, -1) }] }];
    const still = await read(edge, { camera: perspective(0, 0) });
    still.pixel(24, 32, 0.25, 0, 0);
    const jittered = await read(edge, { camera: perspective(0, 0), jitter: [0.375, 0] });
    jittered.pixel(24, 32, 0, 0, 0);
    jittered.pixel(25, 32, 0.25, 0, 0);
  } finally {
    await destroy();
  }
}

export async function checkMotionVisibility(device: GPUDevice) {
  const { mesh, read, destroy } = stage(device);
  const hidden = Array.from({ length: 4097 }, (_, motionId) => ({
    motionId,
    model: matrix(4, 0, 0.5),
  }));
  const front = { model: matrix(0, 0, 0.75) };
  const back = { model: matrix(0.0625, 0, 0.25) };
  try {
    await read([{ mesh, instances: [back, ...hidden, front] }]);
    front.model[12] = 0.125;
    back.model[12] = -0.125;
    const moved = await read([{ mesh, instances: [...hidden, front, back] }]);
    moved.pixel(32, 32, 0.75, -4, 0);
    moved.pixel(21, 32, 0.25, 6, 0);
  } finally {
    await destroy();
  }
}

function rejects(run: () => unknown, reason: RegExp) {
  try {
    run();
  } catch (error) {
    if (error instanceof Error && reason.test(error.message)) return;
    throw error;
  }
  throw Error("Invalid motion input accepted");
}
function denied(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof BudgetError) return;
    throw error;
  }
  throw Error("Exceeded motion budget");
}

export async function checkMotionValidation(device: GPUDevice) {
  const { renderer, draw, mesh, read, destroy } = stage(device);
  const at = (x: number) => ({ model: matrix(x, 0, 0.25), motionId: 1 });
  try {
    rejects(() => renderer.temporalInputs(), /temporal frame/);
    rejects(() => draw([], { msaa: true }), /single sampling/);
    for (const eyeDepth of [0, -1, NaN, 1e48, 1e-55])
      rejects(
        () => draw([], { camera: { ...perspective(0, 0), eyeDepth } }),
        /depth at the camera/,
      );
    rejects(() => draw([], { jitter: [0.51, 0] }), /jitter/);
    rejects(() => draw([], { jitter: [0, NaN] }), /jitter/);
    rejects(() => draw([], { environment: { exposure: 0 } }), /exposure/);
    draw([{ mesh, instances: [at(0)] }]);
    rejects(
      () =>
        draw([
          { mesh, instances: [at(0.5)] },
          { mesh, instances: [at(-0.5)] },
        ]),
      /Duplicate motion/,
    );
    rejects(() => renderer.temporalInputs(), /temporal frame/);
    const valid = await read([{ mesh, instances: [at(0.125)] }]);
    valid.pixel(36, 32, 0.25, -4, 0);
  } finally {
    await destroy();
  }
  rejects(() => renderer.temporalInputs(), /destroyed/);
}

export async function checkRelativeMotion(device: GPUDevice) {
  const { mesh, read, destroy } = stage(device);
  const item = { model: matrix(0, 0, -1) };
  const batches = [{ mesh, instances: [item] }];
  try {
    for (const x of [0, 14354.138, 14354.498, -13263.76, 65506.215, 1e6]) {
      const y = x * 0.7061;
      item.model.set(matrix(x, y, -1));
      const camera = perspective(x, y);
      camera.viewProjection[0] = 1.3679;
      camera.viewProjection[5] = 2.27;
      camera.viewProjection[12] = -x * 1.3679;
      camera.viewProjection[13] = -y * 2.27;
      const inputs = await read(batches, {
        camera: { ...camera, eyeDepth: 0.75 },
        jitter: [x > 10 ? 0.31 : -0.21, 0.17],
      });
      inputs.pixel(32, 32, 0.25, 0, 0);
      inputs.pixel(23, 24, 0.25, 0, 0);
    }
    item.model.set(matrix(0, 0, -1));
    const custom = perspective(0, 0);
    custom.viewProjection[0] = 1.3679;
    custom.viewProjection[5] = 2.27;
    const near = await read(batches, { camera: custom });
    near.pixel(32, 32, 0.25, 0, 0);
    const translated = { ...perspective(0, 0), position: [8, 1, 3] as const, eyeDepth: 0.75 };
    translated.viewProjection.set([-8, -1, -0.75, 3], 12);
    await read([{ mesh, instances: [{ model: matrix(8, 1, 2) }] }], { camera: translated });
    const next = await read(batches, { camera: perspective(0, 0) });
    next.pixel(32, 32, 0.25, 0, 0);
  } finally {
    await destroy();
  }
}

export async function checkMotionBudget(device: GPUDevice) {
  const memory = new Memory({ ram: 1024, vram: 128 * 1024 });
  const { draw, mesh, read, destroy } = stage(device, memory);
  const batch = { mesh, instances: [{ model: matrix(0, 0, 0.25) }], revision: 1 };
  try {
    draw([batch]);
    check(memory.status().ram.used === 512, "Motion uniforms or history missing from RAM");
    check(memory.status().vram.used === 34624, "Motion or depth missing from VRAM");
    const pressure = memory.reserve("Scene load", { ram: 460 });
    try {
      const staticFrame = await read([batch], { jitter: [0.125, -0.25] });
      staticFrame.pixel(32, 32, 0.25, 0, 0);
      check(!staticFrame.reset, "Cached scene lost its camera history");
      batch.revision++;
      batch.instances[0].model[12] = 0.25;
      denied(() => draw([batch]));
    } finally {
      pressure.release();
    }
    denied(() => draw([batch], { width: 128, height: 128 }));
    batch.revision++;
    batch.instances[0].model[12] = 0.125;
    const recovered = await read([batch]);
    recovered.pixel(36, 32, 0.25, -4, 0);
    check(memory.status().ram.used === 512, "Failed frame retained an extra history");
  } finally {
    await destroy();
  }
}

export async function checkSkinMotion(device: GPUDevice) {
  const { renderer, read, destroy } = stage(device);
  const mesh = renderer.createDynamicMesh(square);
  const item = { model: matrix(0, 0, 0.375) };
  const batch = { mesh, instances: [item], revision: 0 };
  try {
    await read([batch]);
    const camera = { position: [0.125, 0, -1], viewProjection: matrix(-0.125, 0) } as const;
    const stable = await read([batch], { camera });
    stable.pixel(28, 32, 0.375, 4, 0);
    const changed = square.vertices.slice();
    changed[0] += 0.125;
    mesh.write(changed);
    const bent = await read([batch]);
    bent.pixel(32, 32, 0.375, 0, 0);
    const next = await read([batch], { camera });
    next.pixel(28, 32, 0.375, 4, 0);
  } finally {
    await destroy();
  }
}
