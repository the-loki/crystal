import { camera } from "@crystal/geometry";
import { Renderer, type Vec3, worldNoiseWGSL } from "@crystal/renderer";
import { Memory, ResourceScope } from "@crystal/resources";
import { proceduralTiles, VirtualTexture } from "@crystal/virtual-texture";
import { waterWGSL } from "@crystal/water";
import { flight, formations } from "../flock.ts";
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
    const lagoon = scope.own(
      createLagoon(renderer, (x) => (x > 6700 && x < 8200 ? 0.032 * (x - 7620) - 0.34 : -24)),
    );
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

async function checkRegions({ frame }: ReturnType<typeof lab>) {
  async function sample(eye: Vec3) {
    const data = await frame(eye, [0, 1200, 0], 18, 0, 0.34);
    const rgb = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) rgb[c] += data[i + c];
    return rgb.map((value) => value / (size * size));
  }
  const river = await sample([-5190, 20, 5296]);
  const outlet = await sample([32, 20, 4901]);
  const lake = await sample([3410, 20, 4900]);
  const shore = await sample([7600, 16, 5000]);
  const tint = (v: number[]) => v[1] - v[2];
  if (
    tint(river) < 4 ||
    tint(lake) > -4 ||
    tint(outlet) >= tint(river) ||
    tint(outlet) <= tint(lake)
  )
    throw Error(`River plume is missing or discontinuous: ${[river, outlet, lake].map(tint)}`);
  if (shore[0] < lake[0] + 12 || shore[1] < lake[1] + 25)
    throw Error("The shallow salt bed is opaque");
}

async function checkSwash({ frame }: ReturnType<typeof lab>) {
  const eye: Vec3 = [7618, 4, 5000];
  const wet = await frame(eye, [0, 800, 0], 18, 0, 0.84);
  const repeat = await frame(eye, [0, 800, 0], 18, 0, 0.84);
  let fine = 0;
  for (let i = 4; i < wet.length; i += 4) {
    if (wet[i] !== repeat[i]) throw Error("Repeated shoreline frame changed");
    if (i % (size * 4) && Math.abs(wet[i] - wet[i - 4]) > 10) fine++;
  }
  if (fine < size * size * 0.005) throw Error(`No broken edge on shoreline foam: ${fine}`);
}

async function checkSampler({ frame }: ReturnType<typeof lab>) {
  const eye: Vec3 = [4296, 32, 3221];
  const time = (1.76 * 84) / (2 * Math.PI);
  const passing = await frame(eye, [0, 90, 0], time, 0, 0.34);
  const gone = await frame(eye, [0, 90, 0], time + 42, 0, 0.34);
  let ahead = 0,
    behind = 0;
  for (let i = 0; i < passing.length; i += 4) {
    if (passing[i] < gone[i] + 32) continue;
    if (i / 4 < size * size * 0.5) behind++;
    if (i / 4 > size * size * 0.77) ahead++;
  }
  if (behind < 1200 || ahead > 24)
    throw Error(`The launch did not leave an aft wake: ${behind} / ${ahead}`);
}

async function checkFlock({ frame }: ReturnType<typeof lab>) {
  const clear: Vec3 = [0, 5000, 0];
  const time = 24;
  const {
    position: [x, , z],
  } = flight(formations[0], 0, time, clear);
  const eye: Vec3 = [x, 8, z];
  const flightFrame = await frame(eye, clear, time);
  const startled = await frame(eye, [x, 3, z], time);
  const repeated = await frame(eye, clear, time);
  let feathers = 0;
  for (let i = 0; i < flightFrame.length; i += 4) {
    if (flightFrame[i] !== repeated[i])
      throw Error("Replaying the flyby left stale wing positions");
    if (flightFrame[i] > startled[i] + 54) feathers++;
  }
  if (feathers < 410) throw Error(`Missing low pelican against the water: ${feathers}`);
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
      await checkRegions(test);
      await checkSwash(test);
      await checkSampler(test);
      await checkFlock(test);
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
