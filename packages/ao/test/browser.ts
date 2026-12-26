/// <reference lib="es2025.float16" />
import { AmbientOcclusion, type OcclusionOptions } from "@crystal/ao";
import {
  box,
  camera,
  lookAt,
  multiply,
  orthographic,
  plane,
  transform,
  transformPoint,
} from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { tracePasses } from "@crystal/graph";
import { type Frame, Renderer, type Vec3 } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";

function check(result: unknown, message: string): asserts result {
  if (!result) throw Error(message);
}
function rejects(run: () => void, type: new (message?: string) => Error) {
  try {
    run();
  } catch (error) {
    if (error instanceof type) return;
    throw error;
  }
  throw Error("Expected an AO error");
}

const width = 193,
  height = 127;
const black: Vec3 = [0, 0, 0];
const position: Vec3 = [2.1, 2.4, 4.3];
const target: Vec3 = [0, 0.45, 0];
const eye = camera({ position, target, aspect: width / height });

function locate(view: Frame["camera"], point: Vec3) {
  const [x, y] = transformPoint(view.viewProjection, point);
  return { x: Math.floor((x * 0.5 + 0.5) * width), y: Math.floor((0.5 - y * 0.5) * height) };
}

function setup(device: GPUDevice, memory = new Memory(), motion = false, invertedDepth = false) {
  const ao = new AmbientOcclusion(device, { memory });
  const renderer = new Renderer(device, "rgba16float", {
    surfaceData: true,
    invertedDepth,
    shadowSize: 4,
    motion,
  });
  const ground = renderer.createMesh(plane(8, 7));
  const block = renderer.createMesh(box([1.45, 1.25, 1.25]));
  const batches = [
    { mesh: ground, instances: [{ model: transform() }] },
    { mesh: block, instances: [{ model: transform([0, 0.625, 0]), emissive: 0.28 }] },
  ];
  const frame: Frame = {
    width,
    height,
    camera: eye,
    batches,
    environment: { ambient: [0.8, 0.7, 0.63], sunColor: [1, 0.8, 0.9], fogDensity: 0 },
    msaa: false,
    shadows: false,
  };
  const color = device.createTexture({
    format: "rgba16float",
    size: [width, height],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const output = color.createView();
  const row = Math.ceil((width * 8) / 256) * 256;
  const size = height * row;
  const raw = device.createBuffer({
    size: size * 3,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const history: string[] = [];
  function record(
    encoder: GPUCommandEncoder,
    options: OcclusionOptions,
    overrides: Partial<Frame> = {},
  ) {
    renderer.render(encoder, output, { ...frame, ...overrides });
    const inputs = renderer.screenInputs();
    check(inputs.indirect, "Missing renderer indirect target");
    const copy = (texture: GPUTexture, index: number) =>
      encoder.copyTextureToBuffer(
        { texture },
        { buffer: raw, bytesPerRow: row, offset: index * size },
        [width, height],
      );
    copy(color, 0);
    copy(inputs.indirect, 1);
    history.length = 0;
    tracePasses(
      () => {},
      () => ao.render(encoder, color, inputs, options),
      {
        encoder,
        write(name) {
          history.push(name);
          return undefined;
        },
      },
    );
    copy(color, 2);
  }
  async function draw(options: OcclusionOptions, overrides: Partial<Frame> = {}) {
    submitCommands(device, (e) => record(e, options, overrides));
    await raw.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(new Float16Array(raw.getMappedRange()));
    raw.unmap();
    function pixel(x: number, y: number, channel = 0) {
      const i = (y * row) / 2 + x * 4 + channel;
      const before = data[i],
        indirect = data[i + size / 2],
        after = data[i + size];
      return { before, indirect, after, loss: before - after };
    }
    function at(p: Vec3) {
      const { x, y } = locate(overrides.camera ?? eye, p);
      return pixel(x, y);
    }
    return { pixel, at };
  }
  async function destroy() {
    ao.destroy();
    ao.destroy();
    raw.destroy();
    color.destroy();
    ground.destroy();
    block.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "AO resources leaked");
  }
  return { ao, frame, color, renderer, memory, history, record, draw, destroy };
}

export async function checkAmbientContacts(device: GPUDevice) {
  for (const inverted of [false, true]) await contacts(device, inverted);
}

async function contacts(device: GPUDevice, invertedDepth: boolean) {
  const { ao, draw, history, destroy } = setup(device, new Memory(), false, invertedDepth);
  const ortho = {
    position,
    invertedDepth,
    viewProjection: multiply(
      orthographic(-3, 3, -1.95, 1.95, 0.1, 40, invertedDepth),
      lookAt(position, target),
    ),
  };
  const perspective = camera({
    position,
    target,
    aspect: width / height,
    invertedDepth,
    near: invertedDepth ? 1e-8 : 0.1,
  });
  try {
    for (const camera of [perspective, ortho]) {
      for (const mode of ["full", "half"] as const) {
        const { pixel, at } = await draw({ mode, radius: 0.95, slices: 5, steps: 5 }, { camera });
        const contact = at([0, 0, 0.705]);
        const flat = at([0, 0, 2.3]);
        check(
          contact.loss > 0.06 && contact.loss > flat.loss + 0.055,
          "Expected tighter contact shading by the wall",
        );
        check(flat.loss < 0.015, "A planar receiver darkened");
        check(history.join() === "AO horizons,AO composite", "Untracked AO passes");
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width; x++) {
            const { before, after, indirect, loss } = pixel(x, y);
            check(
              after >= 0 && after <= before && loss <= indirect + 0.003,
              "AO modified non-ambient lighting",
            );
            check(pixel(x, y, 3).loss === 0, "AO changed coverage");
          }
        const { x, y } = locate(camera, [0, 0, 0.705]);
        const stride = mode === "half" ? 2 : 1;
        const sample = await ao.readPixel(Math.floor(x / stride), Math.floor(y / stride));
        check(sample.visibility < 0.94, "Contact has no raw horizon occlusion");
        const sky = await ao.readPixel(0, 0);
        check(sky.visibility === 1 && pixel(0, 0).loss === 0, "Sky was obscured");
      }
    }
  } finally {
    await destroy();
  }
}

export async function checkAmbientIsolation(device: GPUDevice) {
  const { ao, draw, destroy, history, frame } = setup(device);
  try {
    const settings: OcclusionOptions = { mode: "full", radius: 1.3, intensity: 1.6 };
    const { pixel } = await draw(settings, {
      environment: { ...frame.environment, ambient: black, skyTop: black, skyHorizon: black },
    });
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        check(pixel(x, y).loss === 0, "Direct light or emission was obscured");
    const first = await draw(settings);
    const contact: Vec3 = [0, 0, 0.73];
    const original = first.at(contact).loss;
    const bright = await draw(settings, { environment: { ...frame.environment, exposure: 1.8 } });
    check(
      original > 0.05 && Math.abs(bright.at(contact).loss / original - 1.8) < 0.05,
      "AO exposure mismatch",
    );
    const open = await draw(settings, { batches: frame.batches.slice(0, 1) });
    check(open.at(contact).loss < 0.005, "An absent object still occludes");
    const zero = await draw({ ...settings, intensity: 0 });
    check(
      !history.length && zero.at(contact).loss === 0 && !ao.inspect().bytes,
      "Disabled AO retained work",
    );
  } finally {
    await destroy();
  }
}

export async function checkAmbientBudget(device: GPUDevice) {
  const { ao, draw, memory, destroy, record } = setup(device, new Memory({ vram: 10000 }));
  try {
    await draw({ mode: "half" });
    const stats = ao.inspect();
    check(
      stats.width === 97 && stats.height === 64 && stats.bytes === 97 * 64,
      "Incorrect odd AO allocation",
    );
    const used = memory.status().vram.used;
    rejects(() => submitCommands(device, (e) => record(e, { mode: "full" })), BudgetError);
    check(
      memory.status().vram.used === used && ao.inspect().mode === "half",
      "Failed resize displaced AO",
    );
    rejects(() => submitCommands(device, (e) => record(e, { radius: Number.NaN })), RangeError);
    rejects(
      () =>
        submitCommands(device, (e) => {
          record(e, { mode: "half" });
          throw Error("Cancel");
        }),
      Error,
    );
    check(!ao.inspect().valid, "Canceled AO texture was reused");
    await draw({ mode: "half" });
    const pending = ao.readPixel(1, 1);
    ao.disable();
    check(memory.status().vram.pending >= stats.bytes, "Retired AO escaped the queue budget");
    await pending;
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === used - stats.bytes, "Disabled AO retained a texture");
    await draw({ mode: "half" });
  } finally {
    await destroy();
  }
}

export async function checkAmbientViewChanges(device: GPUDevice) {
  const { ao, frame, draw, destroy } = setup(device, new Memory(), true);
  try {
    const options: OcclusionOptions = { mode: "full", radius: 0.95 };
    const point: Vec3 = [0, 0, 0.74];
    const initial = await draw(options);
    const baseline = initial.at(point).loss;
    const unchanged = ao.texture();
    const rotated = await draw(options, {
      camera: camera({ position: [-2.7, 2.3, 4.1], target, aspect: width / height }),
      jitter: [0.31, -0.16],
      resetHistory: true,
    });
    check(rotated.at(point).loss > 0.045 && ao.texture() === unchanged, "Camera change broke AO");
    const shift = (q: Vec3): Vec3 => [q[0] + 4300, q[1] + 2700, q[2] - 2500];
    const moved = await draw(options, {
      camera: camera({ position: shift(position), target: shift(target), aspect: width / height }),
      batches: frame.batches.map((batch) => ({
        ...batch,
        instances: batch.instances.map((instance) => {
          const m = instance.model;
          return { ...instance, model: transform(shift([m[12], m[13], m[14]])) };
        }),
      })),
    });
    const far = moved.at(shift(point));
    check(
      far.loss > 0.04 &&
        Math.abs(far.loss - baseline) < 0.04 &&
        moved.at(shift([0, 0, 2])).loss < 0.015,
      "World-space AO precision lost after translation",
    );
    const returned = await draw(options);
    check(returned.at(point).loss === baseline, "Static AO has temporal noise");
  } finally {
    await destroy();
  }
}

export async function checkAmbientSurfaceInputs(device: GPUDevice) {
  const { ao, frame, renderer, destroy } = setup(device);
  const color = device.createTexture({
    size: [1, 1],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const tiny = { ...frame, width: 1, height: 1, batches: [] };
  try {
    submitCommands(device, (encoder) => {
      renderer.render(encoder, color.createView(), tiny);
      const screen = renderer.screenInputs();
      const { indirect, ...rest } = screen;
      check(indirect, "No indirect color");
      rejects(() => ao.render(encoder, color, rest), RangeError);
      rejects(() => ao.render(encoder, indirect, screen), RangeError);
      ao.render(encoder, color, screen);
      rejects(() => ao.render(encoder, color, screen), Error);
    });
    check(
      ao.inspect().bytes === 1 && (await ao.readPixel(0, 0)).visibility === 1,
      "Single-pixel background darkened",
    );
    ao.disable();
    rejects(() => ao.texture(), Error);
  } finally {
    color.destroy();
    await destroy();
  }
}
