import { Renderer } from "@crystal/renderer";
import { createTerrain } from "@crystal/streaming";

export async function checkTerrain(device: GPUDevice) {
  const renderer = new Renderer(device, "rgba8unorm", { shadowSize: 32 });
  const stream = createTerrain(renderer, {
    center: [0, 0],
    size: 2,
    maxDepth: 1,
    segments: 4,
    maxLoads: 1,
    rootError: 1,
    height: (x, z) => 0.12 * Math.cos(x * 3 + z),
    color: () => [0, 1, 0],
  });
  const view = { position: [0, 1, 0], height: 64, fovY: 1 } as const;
  const camera = {
    position: view.position,
    viewProjection: new Float32Array([1, 0, 0, 0, 0, 0, -0.5, 0, 0, -1, 0, 0, 0, 0, 0.5, 1]),
  };
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pixels = device.createBuffer({
    size: 64 * 64 * 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  try {
    for (const expected of [1, 4]) {
      const batches = expected === 1 ? stream.update(view) : await stream.settle(view);
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        batches,
        camera,
        width: 64,
        height: 64,
        shadows: false,
        msaa: false,
        environment: {
          fogDensity: 0,
          sunColor: [0, 0, 0],
          ambient: [1, 1, 1],
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
        },
      });
      encoder.copyTextureToBuffer(
        { texture: target },
        { buffer: pixels, bytesPerRow: 256 },
        [64, 64],
      );
      device.queue.submit([encoder.finish()]);
      const stats = await renderer.readStats();
      if (stats.visible !== expected) throw Error("Terrain pages did not reach indirect rendering");
      await pixels.mapAsync(GPUMapMode.READ);
      const data = new Uint8Array(pixels.getMappedRange());
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 1] < 150 || data[i] > 75) throw Error("Uncovered terrain pixel");
      }
      pixels.unmap();
    }
  } finally {
    pixels.destroy();
    target.destroy();
    stream.destroy();
    renderer.destroy();
  }
}
