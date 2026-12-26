import { PostProcessor } from "@crystal/post";
import { type Frame, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { TemporalAA } from "@crystal/taa";

export function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}

export function matrix(x = 0, y = 0, z = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

function vertices(points: number[][]) {
  return new Float32Array(points.flatMap(([x, y]) => [x, y, 0, 0, 0, -1, 0, 0, 1, 1, 1, 1]));
}

const dark = {
  sunColor: [0, 0, 0],
  ambient: [0, 0, 0],
  skyTop: [0, 0, 0],
  skyHorizon: [0, 0, 0],
  fogDensity: 0,
} as const;

function red(buffer: ArrayBuffer, offset: number, size: number) {
  const values = new Float16Array(buffer, offset);
  const pixels = new Float32Array(size * size);
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = values[4 * i];
    check(Number.isFinite(pixels[i]) && pixels[i] >= 0, "Invalid HDR value");
  }
  return pixels;
}

export function scene(device: GPUDevice, budget?: Memory, invertedDepth = false) {
  const memory = new Memory();
  const post = new PostProcessor(device, "rgba8unorm", { hdr: true, memory });
  const renderer = new Renderer(device, post.sceneFormat, {
    motion: true,
    invertedDepth,
    occlusion: true,
    shadowSize: 16,
    memory,
  });
  const taa = new TemporalAA(device, { memory: budget ?? memory });
  const triangle = renderer.createMesh({
    vertices: vertices([
      [-0.75, -0.6875],
      [0.75, -0.6875],
      [-0.75, 0.6875],
    ]),
    indices: new Uint32Array([0, 1, 2]),
  });
  const square = renderer.createMesh({
    vertices: vertices([
      [-0.25, -0.25],
      [0.25, -0.25],
      [0.25, 0.25],
      [-0.25, 0.25],
    ]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const readback = device.createBuffer({
    size: 64 * 64 * 20,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  function record(
    encoder: GPUCommandEncoder,
    frame: Partial<Frame> = {},
    external?: { view: GPUTextureView; color: GPUTexture },
  ) {
    const width = frame.width ?? 64;
    const height = frame.height ?? 64;
    renderer.render(encoder, external?.view ?? post.source(width, height), {
      width,
      height,
      shadows: false,
      occlusion: true,
      camera: { viewProjection: matrix(), position: [0, 0, -1], invertedDepth },
      jitter: taa.jitter(),
      batches: [
        {
          mesh: triangle,
          occluder: true,
          instances: [{ model: matrix(0, 0, 0.25), motionId: 1, emissive: 2 }],
        },
      ],
      ...frame,
      environment: { ...dark, ...frame.environment },
    });
    return { color: external?.color ?? post.sourceTexture(), inputs: renderer.temporalInputs() };
  }
  async function paint(frame: Partial<Frame> = {}) {
    const encoder = device.createCommandEncoder();
    const { color, inputs } = record(encoder, frame);
    check(color.width === 64 && color.height === 64, "Expected full input size");
    const copy = (texture: GPUTexture, offset: number, bytesPerRow: number) =>
      encoder.copyTextureToBuffer({ texture }, { buffer: readback, offset, bytesPerRow }, [64, 64]);
    copy(color, 0, 512);
    taa.resolve(encoder, color, inputs);
    copy(color, 32768, 512);
    post.render(encoder, target.createView());
    copy(target, 65536, 256);
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    try {
      const data = readback.getMappedRange();
      return {
        raw: red(data, 0, 64),
        resolved: red(data, 32768, 64),
        display: new Uint8Array(data, 65536).slice(),
      };
    } finally {
      readback.unmap();
    }
  }
  async function destroy() {
    target.destroy();
    readback.destroy();
    taa.destroy();
    taa.destroy();
    renderer.destroy();
    post.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Leaked render resources");
    check((budget?.status().count ?? 0) === 0, "Leaked temporal resources");
  }
  return { taa, renderer, post, square, record, paint, destroy, target };
}
