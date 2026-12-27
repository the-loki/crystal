import { surface } from "@crystal/geometry";
import { readPixels, submitCommands } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { createTerrain, openMesh } from "@crystal/streaming";
import { compileMesh } from "@crystal/streaming/compiler";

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
  const memory = new Memory({ ram: 4096, vram: 16384 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const page = 1104;
  const { ram, vram } = memory.status();
  const load = memory.reserve("Background resources", {
    ram: ram.limit - ram.used - page,
    vram: vram.limit - vram.used - 5 * page,
  });
  const baseline = memory.status().ram.used;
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
  const held = memory.reserve("Other mesh", { vram: page });
  try {
    if ((await stream.settle(view)).length !== 1)
      throw Error("Missing parent fallback at VRAM limit");
    if (Object.keys(stream.stats().failed).length !== 1)
      throw Error("Unexpected failed page count");
    held.release();
    stream.retry();
    if ((await stream.settle(view)).length !== 4) throw Error("Parent did not refine after retry");
    if (memory.status().vram.used !== vram.limit || memory.status().ram.used !== baseline)
      throw Error("Duplicate terrain charge or stale CPU pages");
    stream.update({ ...view, position: [0, 1000, 0] });
    if (memory.status().vram.pending !== 4416)
      throw Error("Child meshes retired before completion");
    await stream.settle(view);
    await device.queue.onSubmittedWorkDone();
    if ((await stream.settle(view)).length !== 4 || Object.keys(stream.stats().failed).length)
      throw Error("Transient VRAM retirement permanently failed a terrain page");
    if (memory.status().vram.used !== vram.limit || memory.status().ram.used !== baseline)
      throw Error("Retried terrain upload retained CPU payloads");
  } finally {
    held.release();
    load.release();
    stream.destroy();
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count !== 0) throw Error("Leaked terrain allocation");
}

export async function checkMeshStreaming(device: GPUDevice) {
  const width = 193,
    height = 137;
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 8 });
  const wave = surface(
    64,
    48,
    (u, v) => [2 * u - 1, 0.13 * Math.sin(u * 12) * Math.cos(v * 9), 1 - 2 * v],
    [0, 1, 0],
  );
  const alpha = new Float32Array(wave.vertices.length / 12).fill(1);
  const { manifest, pages } = compileMesh({ ...wave, vertexAlpha: alpha }, { leafTriangles: 128 });
  const all = pages.reduce((x, page) => x + page.byteLength, 0);
  const root = manifest.pages[0];
  const group = (id: number) =>
    manifest.pages[id].children.reduce((n, i) => n + pages[i].byteLength, 0);
  const partial = root.bytes + group(0) + Math.max(...root.children.map(group));
  const source = new Blob(pages);
  const stream = await openMesh(
    renderer,
    manifest,
    async ({ offset, bytes }) =>
      new Uint8Array(await source.slice(offset, offset + bytes).arrayBuffer()),
    { memory, maxLoads: 3, maxBytes: partial },
  );
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [width, height],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const view = { position: [-0.7, 1, -0.7], height, fovY: 1, errorPixels: 0.001 } as const;
  const output = target.createView();
  async function draw(scale: number, batches: ReturnType<typeof stream.update>) {
    const offset = scale === 1 ? 0 : -0.62 * scale;
    const camera = {
      position: view.position,
      viewProjection: new Float32Array([
        scale,
        0,
        0,
        0,
        0,
        0,
        -0.5,
        0,
        0,
        -1,
        0,
        0,
        offset,
        0,
        0.5,
        1,
      ]),
    };
    submitCommands(device, (encoder) =>
      renderer.render(encoder, output, {
        width,
        height,
        batches,
        camera,
        shadows: false,
        msaa: false,
        environment: {
          fogDensity: 0,
          sunColor: [0, 0, 0],
          ambient: [1, 1, 1],
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
        },
      }),
    );
    const { data } = await readPixels(device, target);
    for (let i = 0; i < data.length; i += 4)
      if (data[i + 1] < 145)
        throw Error(
          `Visible crack in streamed mesh ${scale} ${batches.length} ${i / 4} ${data.slice(i, i + 4)}`,
        );
    const stats = await renderer.readStats();
    if (stats.instances !== batches.length || !stats.visible)
      throw Error("No indirect stream submission");
    if (scale === 1 && stats.visible !== stats.instances) throw Error("Incorrect cluster culling");
    if (scale > 1 && stats.visible === stats.instances)
      throw Error("Off-screen clusters were not culled");
    return stats;
  }
  try {
    const first = stream.update(view);
    if (first.length !== 1) throw Error("Missing immediate root");
    await draw(1, first);
    const mixed = await stream.settle(view);
    const depths = new Set(stream.stats().selected.map((id) => stream.page(id).depth));
    if (depths.size < 2 || !stream.stats().budgetLimited)
      throw Error("Expected adjacent mixed LODs");
    await draw(1, mixed);
    stream.setLimits({ maxBytes: all });
    const finest = await stream.settle(view);
    if (stream.stats().selectedTriangles !== wave.indices.length / 3)
      throw Error("Incomplete finest cut");
    const full = await draw(1, finest);
    const crop = await draw(4, finest);
    console.log(
      "Geometry pages",
      first.length,
      mixed.length,
      full.visible,
      "cropped",
      crop.visible,
      "source triangles",
      wave.indices.length / 3,
      "root triangles",
      root.triangles,
    );
    stream.setLimits({ maxBytes: root.bytes });
    const coarse = stream.update(view);
    if (coarse.length !== 1 || stream.stats().resident !== 1)
      throw Error("Failed stream budget contraction");
    await draw(1, coarse);
  } finally {
    target.destroy();
    stream.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
  }
  if (memory.status().count) throw Error("Leaked streamed mesh resources");
}
export {
  checkRingContinuity,
  checkRingCoverage,
  checkRingHeightmap,
  checkRingOperations,
  checkRingRelease,
  checkRingTraversal,
} from "./clipmap.ts";
export {
  checkShadowTerrainAgent,
  checkShadowTerrainBudget,
  checkShadowTerrainLayout,
  checkShadowTerrainMotion,
  checkShadowTerrainOffset,
} from "./terrain-shadows.ts";
export {
  checkAbortedClusterRead,
  checkClusterFallback,
  checkClusterInspection,
  checkProjectedCut,
  checkSharedCuts,
  checkVirtualMeshLifetime,
  checkVirtualOperations,
} from "./virtual.ts";
export {
  checkClusterNearPlane,
  checkClusterOcclusion,
  checkClusterOcclusionEdges,
  checkHiddenClusterDemand,
  checkRelativePages,
} from "./visibility.ts";
