import { type Batch, Renderer, type RendererOptions, type Vec3 } from "@crystal/renderer";

function check(pass: boolean, message: string): asserts pass {
  if (!pass) throw Error(message);
}
function close(actual: number, expected: number, tolerance = 0.002) {
  check(Math.abs(actual - expected) < tolerance, `Expected ${expected}, got ${actual}`);
}
const patch = {
  origin: [-0.5, -0.5, 1.5],
  u: [1, 0, 0],
  v: [0, 1, 0],
  normal: [0, 0, -1],
  albedo: [1, 0, 0],
  irradiance: [Math.PI, Math.PI, Math.PI],
} as const;
const room = {
  min: [-1, -1, -0.5],
  max: [1, 1, 1.5],
  grid: [1, 1, 1],
  patches: [patch],
  samples: 1,
} as const;
const transform = (x: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]);
function scene(device: GPUDevice, options: RendererOptions) {
  const renderer = new Renderer(device, "rgba16float", { ...options, shadowSize: 16 });
  const mesh = renderer.createMesh({
    vertices: new Float32Array(
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].flatMap(([x, y]) => [x, y, 0.5, 0, 0, 1, 0, 0, 1, 1, 1, 1]),
    ),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const target = device.createTexture({
    format: "rgba16float",
    size: [33, 33],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const read = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  async function draw(
    x = 0,
    batch: Partial<Batch> = {},
    ambient: Vec3 = [0, 0, 0],
    bakedIntensity = 1,
  ) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      camera: { position: [x, 0, 2], viewProjection: transform(-x) },
      environment: {
        sunColor: [0, 0, 0],
        ambient,
        bakedIntensity,
        skyTop: [0, 0, 0],
        skyHorizon: [0, 0, 0],
        fogDensity: 0,
      },
      width: 33,
      height: 33,
      msaa: false,
      shadows: false,
      batches: [{ mesh, instances: [{ model: transform(x) }], ...batch }],
    });
    encoder.copyTextureToBuffer({ texture: target, origin: [16, 16] }, { buffer: read }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const pixel = Array.from(new Float16Array(read.getMappedRange()));
    read.unmap();
    return pixel;
  }
  return {
    draw,
    renderer,
    destroy() {
      target.destroy();
      read.destroy();
      renderer.destroy();
    },
  };
}

export { check, close, patch, room, scene, transform };
