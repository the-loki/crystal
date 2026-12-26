import { camera } from "@crystal/geometry";
import { Renderer, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { proceduralTiles, VirtualTexture } from "@crystal/virtual-texture";
import { waterWGSL } from "@crystal/water";
import { createLagoon, lagoonSurfaceWGSL } from "../index.ts";

const size = 512;
function lab(device: GPUDevice, memory: Memory) {
  return ResourceScope.build((scope) => {
    const terrain = scope.own(
      new VirtualTexture(device, {
        source: proceduralTiles(8, () => [255, 255, 255, 255]),
        capacity: 4,
        maxLevel: 1,
        memory,
      }),
    );
    const renderer = scope.own(
      new Renderer(device, "rgba8unorm", {
        memory,
        material: terrain.binding,
        shadowSize: 8,
        surfaceWGSL: () => ({
          functions: worldNoiseWGSL + waterWGSL,
          body: `${lagoonSurfaceWGSL}s.albedo*=virtualSample(uv,0u).rgb;`,
        }),
      }),
    );
    const lagoon = scope.own(createLagoon(renderer, () => -24));
    const image = scope.own(
      device.createTexture({
        size: [size, size],
        format: "rgba8unorm",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
      }),
    );
    const read = scope.own(
      device.createBuffer({
        size: size * size * 4,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      }),
    );
    async function frame(
      eye: Vec3,
      craft: Vec3,
      time: number,
      active = 0,
      wind = 0,
      sunlight = false,
    ) {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, image.createView(), {
        width: size,
        height: size,
        msaa: false,
        shadows: false,
        time,
        batches: lagoon.update(eye, time, active, craft, wind),
        camera: camera({
          position: eye,
          target: [eye[0], 0, eye[2]],
          up: [0, 0, -1],
          aspect: 1,
          fovY: sunlight ? 0.68 : Math.PI / 2,
        }),
        environment: {
          ambient: [1, 1, 1],
          sunDirection: [0.16, 0.988, 0.03],
          sunColor: sunlight ? [3.2, 3.2, 3.2] : [0, 0, 0],
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
          fogDensity: 0,
        },
      });
      encoder.copyTextureToBuffer({ texture: image }, { buffer: read, bytesPerRow: size * 4 }, [
        size,
        size,
      ]);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      const rgb = new Uint8Array(read.getMappedRange().slice(0));
      read.unmap();
      return rgb;
    }
    return { frame };
  });
}

async function wake({ frame }: ReturnType<typeof lab>) {
  const eye: Vec3 = [15120, 24, 15360];
  await frame(eye, [15120, 3, 15360], 0);
  const trail = await frame(eye, [15120, 3, 15350], 0.1);
  const dry = await frame(eye, [15120, 45, 15350], 0.1);
  let foam = 0,
    sea = 0,
    wrong = 0;
  for (let i = 0; i < trail.length; i += 4) {
    if (dry[i + 1] > dry[i] + 15) sea++;
    if (trail[i] > dry[i] + 35) {
      foam++;
      if (i / 4 < size * size * 0.14) wrong++;
    }
  }
  if (sea < size * size * 0.95) throw Error("Deep lagoon did not cover the far corner");
  if (foam < 2800 || wrong > 10)
    throw Error("The wake must trail the vehicle at large coordinates");
}

async function scan({ frame }: ReturnType<typeof lab>) {
  const eye: Vec3 = [4500, 120, 2800];
  const cold = await frame(eye, eye, 0.74, 0);
  const hot = await frame(eye, eye, 0.74, 1);
  let lit = 0;
  for (let i = 1; i < hot.length; i += 4) if (hot[i] > cold[i] + 8) lit++;
  if (lit < 2300) throw Error("The active scan pulse failed to reach the lake");
}

async function checkGusts({ frame }: ReturnType<typeof lab>) {
  const eye: Vec3 = [3990, 13, 3330],
    craft: Vec3 = [3990, 52, 3330];
  const light = await frame(eye, craft, 32, 0, 0.34, true);
  const gale = await frame(eye, craft, 32, 0, 0.9, true);
  const repeat = await frame(eye, craft, 32, 0, 0.34, true);
  let changed = 0;
  for (let i = 0; i < light.length; i += 4) {
    if (Math.abs(gale[i] - light[i]) > 10) changed++;
    if (light[i] !== repeat[i]) throw Error("A wind edit left stale reflections");
  }
  if (changed < size * size * 0.05) throw Error("No wind variation on sunlit water");
}

export async function verify() {
  const request = () => navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  let adapter = await request();
  if (!adapter) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    adapter = await request();
  }
  if (!adapter) throw Error("No WebGPU adapter");
  const device = await adapter.requestDevice();
  try {
    device.pushErrorScope("validation");
    const memory = new Memory(),
      test = lab(device, memory);
    try {
      await wake(test);
      await scan(test);
      await checkGusts(test);
    } finally {
      test.destroy();
    }
    await device.queue.onSubmittedWorkDone();
    const failure = await device.popErrorScope();
    if (failure) throw Error(failure.message);
    if (memory.status().count !== 0) throw Error("Lagoon resources still live after release");
  } finally {
    device.destroy();
  }
}
