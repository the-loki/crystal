import { createGrove, floraSurfaceWGSL } from "@crystal/flora";
import { camera, plane, surface, transform } from "@crystal/geometry";
import { openGPU, readPixels, submitCommands } from "@crystal/gpu";
import { type Batch, Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { Atmosphere, daylight } from "@crystal/sky";
import { circuitGeometry, circuitSurfaceWGSL } from "../../circuit.ts";
import { trackPosition } from "../../road.ts";
import { Build, tag } from "../build.ts";
import { createTown, townSurfaceWGSL } from "../index.ts";
import { boroughs } from "../plan.ts";
import { terracePoint } from "../terrain.ts";

type Photo = (name: string, data: string) => Promise<void>;
type Pose = [number, number, number];
const shots: [string, Pose, Pose, number, number][] = [
  ["start", [-8, -1.4, 2.36], [42, 0, 3], 0.94, 50],
  ["arcade", [2, 4, 2.2], [10, 17, 4.4], 0.981, 27],
  ["hillside", [66, -62, 37], [56, 48, 23], 0.865, 95],
  ["across", [716, 1, 5], [971, 23, 19], 0.331, 90],
  ["approach", [904, 1, 3.2], [960, 7, 5.3], 0.822, 69],
  ["cathedral", [987, -13, 8.71], [984, 34, 17], 1.171, 62],
  ["plaza", [951, 2, 2.7], [984, 35, 12.4], 0.894, 53],
  ["fountain", [1000, 4, 2], [1008, 17, 2.1], 0.777, 38],
  ["inn", [972, -1, 2.9], [968, -18, 2.8], 0.782, 35],
  ["finish", [1738, -2, 3.1], [1772, 2, 4.6], 0.887, 63],
  ["pergola", [1729, 4.8, 24], [1731, 21, 19], 0.788, 42],
  ["hotels", [1721, -54, 23], [1735, 42, 21], 0.801, 95],
];

function board(renderer: Renderer) {
  const batches: Batch[] = [];
  for (const { start, end } of boroughs) {
    for (const sign of [-1, 1]) {
      const from = start - 8,
        to = end + 8;
      const land = surface(
        (to - from) * 0.5,
        sign === 1 ? 162 : 28,
        (u, v) => {
          const d = from + (to - from) * u;
          const lane = sign === 1 ? 7.54 + v * 162 : -35.54 + 28 * v;
          const fall = Math.max(0, -lane - 24);
          const [x, y, z] = terracePoint(d, lane, -0.075 - fall * fall * 0.31);
          return [x, Math.min(y, (Math.min(d - from, to - d) - 1) * 24), z];
        },
        [0.253, 0.211, 0.143],
      );
      batches.push({
        mesh: renderer.createMesh(land),
        surface: "stone",
        instances: [{ model: transform() }],
        revision: 0,
      });
    }
  }
  for (const { variant, mesh } of circuitGeometry()) {
    const tint = variant === 1 ? ([0.018, 0.022, 0.026] as const) : ([1, 1, 1] as const);
    batches.push({
      mesh: renderer.createMesh(mesh),
      surface: "custom",
      pbr: renderer.createMaterial({ variant }),
      instances: [{ model: transform(), tint }],
      revision: 0,
    });
  }
  batches.push({
    mesh: renderer.createMesh(plane(3500, 3500, [0.014, 0.147, 0.201])),
    surface: "stone",
    instances: [{ model: transform([0, 0, 1081]) }],
    castShadow: false,
    revision: 0,
  });
  return batches;
}

async function save(device: GPUDevice, target: GPUTexture, name: string, photo: Photo) {
  const { data, width, height } = await readPixels(device, target);
  const output = new OffscreenCanvas(width, height);
  const c = output.getContext("2d");
  if (!c) throw Error("No capture canvas");
  c.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  const blob = await output.convertToBlob();
  const reader = new FileReader();
  await new Promise<void>((ok, bad) => {
    reader.onerror = bad;
    reader.onload = () => ok();
    reader.readAsDataURL(blob);
  });
  await photo(name, String(reader.result).split(",")[1]);
}

function checkStrokes(data: Uint8Array, width: number) {
  // Inspect only the chalk rows inside the board, excluding the border and title.
  let flips = 0,
    min = 255,
    max = 0;
  for (let y = 16; y < 49; y++)
    for (let x = 12; x < 22; x++) {
      const sample = (i: number) => data[(y * width + x + 40 * i) * 4 + 1];
      min = Math.min(min, sample(0));
      max = Math.max(max, sample(0));
      for (let i = 1; i < 7; i++) {
        const a = sample(i) - sample(i - 1),
          b = sample(i + 1) - sample(i);
        if (a * b < 0 && Math.min(Math.abs(a), Math.abs(b)) >= 18) flips++;
      }
    }
  console.log("Chalkboard", min, max, flips);
  if (flips > 2 || max - min < 16)
    throw Error("Minified chalk lettering must stay legible and stable");
}

async function checkFacade(device: GPUDevice, renderer: Renderer) {
  // One row of identical boards shifted by 1/8px each, in a single render.
  const width = 320,
    height = 64;
  const board = new Build(0);
  board.panel(0, 0, 0, 25, 48, [0.031, 0.048, 0.033], tag.menu);
  // Two white caps in front of a black wall, viewed from below and above.
  board.panel(-20, 0, -2, 12, 62, [0, 0, 0], tag.dark);
  for (const y of [-26, 26])
    board.quad([-25, y, 29], [-15, y, 29], [-25, y, 0], [-15, y, 0], [1, 1, 1], tag.plaster);
  const pbr = renderer.createMaterial({ variant: 600 });
  const mesh = renderer.createMesh(board.finish());
  const instances = Array.from({ length: 8 }, (_, i) => ({
    model: transform([40 * i - 140 + i / 8, 0, 0]),
  }));
  const target = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  try {
    const eye = camera({
      position: [0, 0, 320],
      target: [0, 0, 0],
      fovY: 2 * Math.atan(height / 640),
      aspect: width / height,
    });
    submitCommands(device, (e) =>
      renderer.render(e, target.createView(), {
        width,
        height,
        camera: eye,
        batches: [{ mesh, pbr, surface: "custom", instances }],
        msaa: false,
        shadows: false,
        environment: { sunColor: [0, 0, 0], ambient: [1, 1, 1], fogDensity: 0 },
      }),
    );
    const { data } = await readPixels(device, target);
    checkStrokes(data, width);
    const cap = (y: number) => data[(y * width + width / 2) * 4 + 1];
    if (cap(59) - cap(4) < 80)
      throw Error(`Roof cap visible through wall: front ${cap(59)}, back ${cap(4)}`);
  } finally {
    mesh.destroy();
    pbr.destroy();
    target.destroy();
  }
}

async function shoot(device: GPUDevice, renderer: Renderer, memory: Memory, photo: Photo) {
  const width = 1440,
    height = 900;
  const target = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const out = target.createView();
  const denied = new Memory({ vram: 1 });
  try {
    createTown(renderer, { device, memory: denied });
    throw Error("Nameplate budget was ignored");
  } catch (error) {
    if (!(error instanceof BudgetError)) throw error;
  }
  if (denied.status().count > 0) throw Error("Leaked construction");
  const terrain = board(renderer);
  const start = performance.now();
  const before = memory.usage().vram.used;
  const town = createTown(renderer, { device, memory });
  console.log("Town loaded", performance.now() - start, memory.usage().vram.used - before);
  const grove = createGrove(renderer, town.plants, { device, memory });
  try {
    for (const [name, from, to, fovY, shadowRadius] of shots) {
      const p = trackPosition(...from);
      const point = trackPosition(...to);
      const eye = camera({
        position: p,
        target: point,
        fovY,
        aspect: width / height,
        near: 0.27,
        far: 1800,
      });
      const environment = {
        sunDirection: [-0.76, 0.64, -0.46] as const,
        sunColor: [3.824, 3.368, 2.784] as const,
        ambient: [0.254, 0.317, 0.407] as const,
        fogColor: [0.52, 0.664, 0.794] as const,
        fogDensity: 0.0025,
        shadowCenter: point,
        shadowRadius,
        shadowBias: 0.000139,
      };
      const draw = () => {
        const batches = [...town.update(p), ...grove.update(p), ...terrain];
        submitCommands(device, (e) =>
          renderer.render(e, out, { width, height, camera: eye, batches, environment, msaa: true }),
        );
      };
      draw();
      draw();
      const stats = await renderer.readStats();
      const visible = stats.visibleByBatch.slice(0, town.batches.length).reduce((a, b) => a + b, 0);
      console.log(name, JSON.stringify({ ...town.stats, visible, upload: stats.uploadedBytes }));
      if (!visible || stats.uploadedBytes)
        throw Error("Stationary town did not retain visible instances");
      await save(device, target, name, photo);
    }
  } finally {
    grove.destroy();
    town.destroy();
    target.destroy();
    for (const batch of terrain) {
      batch.pbr?.destroy();
      batch.mesh.destroy();
    }
  }
}

export async function run(photo: Photo) {
  const gpu = await openGPU(new OffscreenCanvas(1, 1));
  const { device } = gpu;
  console.log("WebGPU", device.adapterInfo.vendor);
  const memory = new Memory();
  device.pushErrorScope("validation");
  const sky = new Atmosphere(device, { memory, width: 1536 });
  submitCommands(device, (e) =>
    sky.update(e, { ...daylight, sunDirection: [-0.76, 0.64, -0.46], sunIntensity: 5.4 }),
  );
  const renderer = new Renderer(device, "rgba8unorm", {
    memory,
    sky,
    shadowSize: 3072,
    surfaceWGSL: [townSurfaceWGSL, floraSurfaceWGSL, circuitSurfaceWGSL].join("\n"),
  });
  try {
    const shader = await device.popErrorScope();
    if (shader) throw Error(shader.message);
    device.pushErrorScope("validation");
    await checkFacade(device, renderer);
    await shoot(device, renderer, memory, photo);
    const issue = await device.popErrorScope();
    if (issue) throw Error(issue.message);
  } finally {
    renderer.destroy();
    sky.destroy();
    await device.queue.onSubmittedWorkDone();
    gpu.destroy();
  }
  if (memory.status().count) throw Error("Leaked town resources");
  console.log("PASS Town");
}
