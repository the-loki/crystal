/// <reference lib="es2025.float16" />
import { Fog, type FogOptions } from "@crystal/fog";
import { camera, plane, transform, type Vec3 } from "@crystal/geometry";
import { type Frame, Renderer, type RendererOptions } from "@crystal/renderer";
import { Memory } from "@crystal/resources";

function close(value: number, expected: number, tolerance = 0.003) {
  if (!(Math.abs(value - expected) < tolerance)) throw Error(`Expected ${expected}, got ${value}`);
}
function fixture(device: GPUDevice, extra: RendererOptions = {}) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    sampleDepth: true,
    shadowSize: 128,
    ...extra,
  });
  const fog = new Fog(device, { memory });
  const color = device.createTexture({
    size: [65, 65],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const buffer = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const mesh = renderer.createMesh(plane(30, 30));
  const wall = {
    mesh,
    instances: [{ model: transform([0, 0, 0], [Math.PI / 2, 0, 0]), emissive: 1 }],
  };
  const view = color.createView();
  const scene = (eye: Vec3 = [0, 0, 4], target: Vec3 = [0, 0, 0]): Frame => ({
    width: 65,
    height: 65,
    camera: camera({ position: eye, target, aspect: 1 }),
    batches: [wall],
    msaa: false,
    shadows: false,
    environment: {
      sunColor: [0, 0, 0],
      ambient: [0, 0, 0],
      skyHorizon: [0, 0, 0],
      skyTop: [0, 0, 0],
      fogDensity: 0,
    },
  });
  async function paint(settings: FogOptions, frame = scene(), x = 32, y = 32) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, view, frame);
    fog.render(encoder, color, renderer.screenInputs(), settings);
    encoder.copyTextureToBuffer({ texture: color, origin: { x, y } }, { buffer }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const rgba = Array.from(new Float16Array(buffer.getMappedRange()));
    buffer.unmap();
    return rgba;
  }
  async function destroy() {
    renderer.destroy();
    fog.destroy();
    fog.destroy();
    buffer.destroy();
    color.destroy();
    await device.queue.onSubmittedWorkDone();
    if (memory.status().count) throw Error("Retained fog resources");
  }
  return { fog, paint, scene, destroy };
}

export async function checkHeightFog(device: GPUDevice) {
  const { paint, scene, destroy } = fixture(device);
  try {
    const layer = { height: 0, density: 0.25, falloff: 0.5 };
    const options: FogOptions = { mode: "height", layers: [layer], color: [0, 0, 1], sun: 0 };
    const clear = await paint({ mode: "off" });
    close(clear[0], 1);
    for (const msaa of [true, false]) {
      const c = await paint(options, { ...scene(), msaa });
      close(c[0], Math.exp(-1));
      close(c[2], 1);
      close(c[3], 1);
      const high = await paint(options, { ...scene([0, 2, 4], [0, 2, 0]), msaa });
      close(high[0], Math.exp(-Math.exp(-1)));
    }
    const diagonal = await paint(options, scene([0, 3, 4]));
    close(diagonal[0], Math.exp((-1.25 * (1 - Math.exp(-1.5))) / 1.5));
    const horizontal = await paint(options, scene([0, 0.00001, 4]));
    close(horizontal[0], Math.exp(-1));
    const layers = await paint({
      ...options,
      layers: [layer, { ...layer, falloff: 0 }],
      start: 1,
      distance: 2,
    });
    close(layers[0], Math.exp(-0.5));
    close((await paint({ ...options, start: 5 }))[0], 1);
    const sky = {
      ...scene(),
      batches: [],
      environment: {
        sunColor: [0, 0, 0] as const,
        skyHorizon: [0, 0, 0] as const,
        skyTop: [0, 0, 0] as const,
        exposure: 3,
      },
    };
    close((await paint({ ...options, sky: false }, sky))[2], 0);
    close(
      (await paint({ ...options, distance: 4, sky: true }, sky))[2],
      3 * (1 - Math.exp(-1)),
      0.008,
    );
  } finally {
    await destroy();
  }
}

export async function checkHeightValidation(device: GPUDevice) {
  const { fog, paint, destroy } = fixture(device);
  try {
    for (const bad of [
      { mode: "unsupported" } as unknown as FogOptions,
      { layers: [{ density: -1 }] },
      { layers: [{ density: 0 }, { density: 1 }, { density: 2 }] },
      { start: 1, distance: 1 },
      { anisotropy: 1 },
      { color: [1, NaN, 0] as const },
    ]) {
      let failed = false;
      try {
        await paint(bad);
      } catch (e) {
        failed = e instanceof RangeError;
      }
      if (!failed) throw Error(`Invalid atmosphere was accepted ${JSON.stringify(bad)}`);
    }
    await paint({ layers: [{ density: 0.1 }], sky: false });
    if (fog.inspect().mode !== "height" || fog.inspect().gridBytes !== 0)
      throw Error("The height path must not allocate 3D textures");
    await paint({ mode: "off" });
    if (fog.inspect().mode !== "off") throw Error("Stale fog activation");
  } finally {
    await destroy();
  }
}
