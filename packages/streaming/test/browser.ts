import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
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

export async function checkTerrainBudget(device: GPUDevice) {
  const memory = new Memory({ ram: 1360, vram: 9880 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const stream = createTerrain(renderer, {
    center: [0, 0],
    size: 8,
    segments: 2,
    maxDepth: 1,
    height: () => 0,
    rootError: 1,
    memory,
  });
  const view = { position: [0, 1, 0], height: 128, fovY: 1 } as const;
  const held = memory.reserve("Other mesh", { vram: 1104 });
  try {
    if ((await stream.settle(view)).length !== 1)
      throw Error("Missing parent fallback at VRAM limit");
    if (Object.keys(stream.stats().failed).length !== 1)
      throw Error("Unexpected failed page count");
    held.release();
    stream.retry();
    if ((await stream.settle(view)).length !== 4) throw Error("Parent did not refine after retry");
    if (memory.status().vram.used !== 9880 || memory.status().ram.used !== 256)
      throw Error("Duplicate terrain charge or stale CPU pages");
    stream.update({ ...view, position: [0, 1000, 0] });
    if (memory.status().vram.pending !== 4416)
      throw Error("Child meshes retired before completion");
    await stream.settle(view);
    await device.queue.onSubmittedWorkDone();
    if ((await stream.settle(view)).length !== 4 || Object.keys(stream.stats().failed).length)
      throw Error("Transient VRAM retirement permanently failed a terrain page");
    if (memory.status().vram.used !== 9880 || memory.status().ram.used !== 256)
      throw Error("Retried terrain upload retained CPU payloads");
  } finally {
    held.release();
    stream.destroy();
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count !== 0) throw Error("Leaked terrain allocation");
}
