import { bakeLightmap, uploadLightmap } from "@crystal/lightmap";
import { Renderer } from "@crystal/renderer";

const receiver = {
  origin: [-0.5, -0.5, 0.5],
  u: [1, 0, 0],
  v: [0, 1, 0],
  normal: [0, 0, -1],
} as const;
const patch = {
  ...receiver,
  origin: [-0.5, -0.5, -0.5],
  normal: [0, 0, 1],
  albedo: [0, 0.5, 0],
  irradiance: [2 * Math.PI, 2 * Math.PI, 2 * Math.PI],
} as const;
const matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export async function checkLightmap(device: GPUDevice) {
  const renderer = new Renderer(device, "rgba8unorm", { shadowSize: 16 });
  const mesh = renderer.createMesh({
    vertices: new Float32Array(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].flatMap(([u, v]) => [u - 0.5, v - 0.5, 0.5, 0, 0, -1, u, v, 1, 1, 1, 1]),
    ),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const target = device.createTexture({
    size: [16, 16],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const readback = device.createBuffer({
    size: 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  async function center(blocked: boolean) {
    const blockers = blocked ? [{ ...receiver, origin: [-0.5, -0.5, 0] as const }] : [];
    const light = bakeLightmap({ width: 7, height: 5, receiver, patches: [patch], blockers });
    const texture = uploadLightmap(device, light);
    try {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        width: 16,
        height: 16,
        shadows: false,
        msaa: false,
        camera: { position: [0, 0, -1], viewProjection: matrix },
        environment: {
          ambient: [0, 0, 0],
          sunColor: [0, 0, 0],
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
          fogDensity: 0,
        },
        batches: [{ mesh, instances: [{ model: matrix }], lightmap: texture.createView() }],
      });
      encoder.copyTextureToBuffer(
        { texture: target, origin: [8, 8] },
        { buffer: readback },
        [1, 1],
      );
      device.queue.submit([encoder.finish()]);
      await readback.mapAsync(GPUMapMode.READ);
      const pixel = new Uint8Array(readback.getMappedRange().slice(0));
      readback.unmap();
      return pixel;
    } finally {
      texture.destroy();
    }
  }
  try {
    const green = await center(false);
    const black = await center(true);
    if (green[1] < 120 || green[0] !== 0 || green[2] !== 0 || black[1] !== 0)
      throw Error(`Unblocked and blocked bounce pixels were ${green} and ${black}`);
  } finally {
    readback.destroy();
    target.destroy();
    renderer.destroy();
  }
}

export {
  checkIrradianceAgent,
  checkIrradianceBudget,
  checkIrradianceEnvironment,
  checkIrradianceGrid,
  checkIrradianceLighting,
  checkIrradianceTransition,
  checkIrradianceWall,
} from "./irradiance.ts";
