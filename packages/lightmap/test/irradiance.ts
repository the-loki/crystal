import { Catalog } from "@crystal/agent";
import { EnvironmentProbe } from "@crystal/environment";
import { uploadLightmap } from "@crystal/lightmap";
import { irradianceOperations } from "@crystal/lightmap/agent";
import {
  bakeIrradiance,
  IrradianceVolume,
  irradianceSize,
  sampleIrradiance,
} from "@crystal/lightmap/volume";
import { type Batch, Renderer, type RendererOptions, type Vec3 } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";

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

export async function checkIrradianceLighting(device: GPUDevice) {
  const volume = new IrradianceVolume(device, { grid: room.grid, capacity: 1 });
  const { draw, destroy } = scene(device, { irradiance: volume });
  const map = uploadLightmap(device, {
    width: 1,
    height: 1,
    pixels: new Float16Array([0, 0, 2, 1]),
  });
  try {
    const ambient: Vec3 = [0.2, 0.1, 0.05];
    const base = await draw(0, {}, ambient);
    volume.load("interior", bakeIrradiance(room));
    const red = await draw(0, {}, ambient);
    close(red[0] - base[0], 1 / Math.PI);
    close(red[1], base[1]);
    close((await draw(0, {}, ambient, 0))[0], base[0]);
    close((await draw(0, {}, ambient, 0.25))[0] - base[0], 0.25 / Math.PI);
    close((await draw(1.25, {}, ambient))[0], base[0]);
    const staticLight = await draw(0, { lightmap: map.createView() });
    close(staticLight[0], 0);
    close(staticLight[2], 2 / Math.PI);
    close((await draw(0, { lightmap: map.createView() }, [0, 0, 0], 0.5))[2], 1 / Math.PI);
    close((await draw(0, { instances: [{ model: transform(0), metallic: 1 }] }))[0], 0);
    volume.unload("interior");
    close((await draw(0, {}, ambient))[0], base[0]);
  } finally {
    map.destroy();
    destroy();
    volume.destroy();
  }
}

function coloured(x: number, albedo: Vec3) {
  return bakeIrradiance({
    ...room,
    min: [x - 1, -1, -0.5],
    max: [x + 1, 1, 1.5],
    patches: [{ ...patch, albedo, origin: [x - 0.5, -0.5, 1.5] }],
  });
}
export async function checkIrradianceTransition(device: GPUDevice) {
  const volume = new IrradianceVolume(device, { grid: room.grid, capacity: 2 });
  const { draw, destroy } = scene(device, { irradiance: volume });
  try {
    volume.load("lit", coloured(-0.5, [1, 0, 0]), 1);
    volume.load("cold", coloured(0.5, [0, 0, 1]), 1);
    for (const [x, blue] of [
      [-0.5, 0],
      [-0.25, 0.15625],
      [0, 0.5],
      [0.25, 0.84375],
      [0.5, 1],
    ]) {
      const rgb = await draw(x);
      close(rgb[0], (1 - blue) / Math.PI);
      close(rgb[1], 0);
      close(rgb[2], blue / Math.PI);
    }
    volume.configure({ intensity: 0 });
    close((await draw())[2], 0);
    volume.configure({ intensity: 0.5 });
    close((await draw())[0], 0.25 / Math.PI);
    volume.configure({ normalBias: 1.1 });
    close((await draw())[2], 0);
    volume.configure();
    volume.unload("cold");
    close((await draw())[0], 0.5 / Math.PI);
    volume.load("hall", coloured(0.5, [0, 1, 0]), 1);
    const again = await draw();
    close(again[1], 0.5 / Math.PI);
    close(again[2], 0);
  } finally {
    destroy();
    volume.destroy();
  }
}

export async function checkIrradianceGrid(device: GPUDevice) {
  const brick = bakeIrradiance({ ...room, grid: [3, 2, 4] });
  const volume = new IrradianceVolume(device, { grid: brick.grid, capacity: 3 });
  const { draw, destroy } = scene(device, { irradiance: volume });
  try {
    volume.load("right", { ...brick, min: [1, -1, -0.5], max: [3, 1, 1.5] });
    volume.load("middle", brick);
    volume.load("left", { ...brick, min: [-3, -1, -0.5], max: [-1, 1, 1.5] });
    for (const [point, n] of [
      [
        [0, 0, 0.5],
        [0, 0, 1],
      ],
      [
        [-0.82, -0.24, 0.85],
        [1, -1, 3],
      ],
      [
        [0.18, 0.49, 0.67],
        [-0.6, -0.1, -0.45],
      ],
      [
        [0.998, -0.998, -0.499],
        [-1, 0, 0],
      ],
      [
        [-0.998, 0.998, 1.499],
        [0, -1, 0.1],
      ],
    ] as const) {
      const expected = sampleIrradiance(brick, point, n);
      const actual = await volume.sample(point, n);
      for (let i = 0; i < 3; i++) close(actual[i], expected[i], 0.01);
    }
    const face = await volume.sample([0, 0, 0.5], [0, 0, 1]);
    close((await draw())[0], face[0] / Math.PI);
    volume.unload("middle");
    close(
      (await volume.sample([1, 0, 0.5], [0, 0, 1]))[0],
      sampleIrradiance(brick, [-1, 0, 0.5], [0, 0, 1])[0],
    );
    close((await volume.sample([0, 0, 0.5], [0, 0, 1]))[0], 0);
  } finally {
    destroy();
    volume.destroy();
  }
}

function rejected(run: () => unknown, type: ErrorConstructor | typeof BudgetError = RangeError) {
  try {
    run();
  } catch (error) {
    if (error instanceof type) return;
    throw error;
  }
  throw Error("Expected irradiance rejection");
}
export async function checkIrradianceBudget(device: GPUDevice) {
  const options = { grid: room.grid, capacity: 1 };
  const size = irradianceSize(options);
  const small = new Memory({ vram: size.vram - 1 });
  rejected(() => new IrradianceVolume(device, { ...options, memory: small }), BudgetError);
  check(small.status().count === 0, "Failed allocation left a charge");
  rejected(
    () =>
      new IrradianceVolume(device, {
        ...options,
        grid: [device.limits.maxTextureDimension3D, 1, 1],
      }),
  );
  const memory = new Memory({ ram: size.ram + 48, vram: size.vram + 48 });
  const volume = new IrradianceVolume(device, { ...options, memory });
  try {
    check(
      size.vram === 96 && memory.status().vram.used === 96 && memory.status().ram.used === 48,
      "Unexpected atlas allocation",
    );
    const red = bakeIrradiance(room);
    volume.load("room", red);
    red.pixels.fill(NaN);
    rejected(() => volume.load("room", red));
    rejected(() => volume.load("extra", bakeIrradiance(room)));
    rejected(() => volume.load("room", bakeIrradiance({ ...room, grid: [1, 1, 2] })));
    rejected(() => volume.load(" ", bakeIrradiance(room)));
    rejected(() => volume.configure({ normalBias: -1 }));
    rejected(() => volume.configure({ intensity: Infinity }));
    const stats = volume.inspect();
    check(
      stats.cells.length === 1 && stats.cells[0].id === "room" && stats.residentBytes === 48,
      "Corrupt resident statistics",
    );
    close((await volume.sample([0, 0, 0.5], [0, 0, 1]))[0], 1);
    check(
      memory.status().vram.peak === 144 && memory.status().vram.used === 96,
      "Inspection retained scratch buffers",
    );
    volume.load("room", coloured(0, [0, 1, 0]));
    close((await volume.sample([0, 0, 0.5], [0, 0, 1]))[1], 1);
    check(volume.unload("room") && !volume.unload("room"), "Duplicate release succeeded");
    check(
      volume.inspect().residentBytes === 0 && memory.status().vram.used === 96,
      "Slot release changed the pool budget",
    );
  } finally {
    volume.destroy();
    volume.destroy();
  }
  rejected(() => volume.configure(), Error);
  await device.queue.onSubmittedWorkDone();
  await new Promise((resolve) => setTimeout(resolve, 0));
  check(memory.status().count === 0 && volume.inspect().destroyed, "Volume survived disposal");
}

export async function checkIrradianceEnvironment(device: GPUDevice) {
  const panorama = device.createTexture({
    size: [2, 1],
    format: "rgba16float",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture: panorama },
    new Float16Array([0, 1, 0.5, 1, 0, 1, 0.5, 1]),
    {},
    [2, 1],
  );
  const sky = new EnvironmentProbe(device, { size: 16, samples: 16 });
  const encoder = device.createCommandEncoder();
  sky.update(encoder, panorama);
  device.queue.submit([encoder.finish()]);
  const volume = new IrradianceVolume(device, { grid: room.grid, capacity: 1 });
  const { draw, destroy, renderer } = scene(device, {
    irradiance: volume,
    indirect: sky,
    surfaceData: true,
  });
  const pbr = renderer.createMaterial({ coat: 0.15 });
  try {
    const base = await draw(0, { pbr });
    check(base[1] > 0.8 && base[2] > 0.4, "No sky on matte material");
    volume.load("red", bakeIrradiance(room));
    const mix = await draw(0, { pbr });
    check(mix[0] > 0.25 && mix[0] < 0.32, "Missing local irradiance with a coated material");
    const dusk = await draw(0, { pbr }, [0, 0, 0], 0.17);
    close(dusk[0], mix[0] * 0.17);
    close(dusk[1], base[1]);
    close(dusk[2], base[2]);
    close(mix[1], base[1]);
    close(mix[2], base[2]);
    const mirror = await draw(0, { pbr, instances: [{ model: transform(0), metallic: 1 }] });
    close(mirror[0], 0);
    check(mirror[1] > 0.8, "Probe replaced IBL specular lighting");
  } finally {
    destroy();
    volume.destroy();
    sky.destroy();
    panorama.destroy();
  }
}

export async function checkIrradianceAgent(device: GPUDevice) {
  const volume = new IrradianceVolume(device, { grid: room.grid, capacity: 1 });
  const catalog = new Catalog();
  const remove = catalog.install(
    irradianceOperations(volume, "garage", new Map([["bay-2", () => bakeIrradiance(room)]])),
  );
  const read = catalog.connect(["read"]);
  const write = catalog.connect(["write", "debug"]);
  const query = { point: [0, 0, 0.5], normal: [0, 0, 1] };
  try {
    check((await read.invoke("garage.stats", {})).ok, "Cannot inspect volume");
    const sources = await read.invoke("garage.sources", {});
    check(
      sources.ok && (sources.value as { ids: string[] }).ids[0] === "bay-2",
      "Missing authorized lighting source",
    );
    check(
      !(await read.invoke("garage.sample", query)).ok,
      "Read permission let an agent run a GPU query",
    );
    check(
      !(await read.invoke("garage.load", { id: "bay-2" })).ok,
      "Read permission changed residency",
    );
    check(
      !(await write.invoke("garage.load", { id: "https://example.org" })).ok,
      "Unknown irradiance source accepted",
    );
    check(
      (await write.invoke("garage.load", { id: "bay-2", fade: 0.1 })).ok,
      "Could not load an approved brick",
    );
    check(
      !(await write.invoke("garage.configure", { normalBias: -1 })).ok,
      "Negative bias accepted",
    );
    check(
      (await write.invoke("garage.configure", { intensity: 0.25 })).ok,
      "Failed to tune irradiance",
    );
    check(
      !(await write.invoke("garage.sample", { ...query, normal: [0, 0, 0] })).ok,
      "Accepted a zero normal",
    );
    const hit = await write.invoke("garage.sample", query);
    check(hit.ok, "GPU irradiance query failed");
    close((hit.value as { irradiance: Vec3 }).irradiance[0], 0.25);
    check(
      (await write.invoke("garage.unload", { id: "bay-2" })).ok,
      "Could not release a partition",
    );
    check(volume.inspect().residentBytes === 0, "Agent unload retained the brick");
  } finally {
    remove();
    volume.destroy();
  }
  check(!(await read.invoke("garage.stats", {})).ok, "Uninstalled volume remained visible");
}

export async function checkIrradianceWall(device: GPUDevice) {
  const wall = { origin: [0, 0, -0.5], u: [0, 1, 0], v: [0, 0, 1] } as const;
  const options = {
    ...room,
    min: [-1, -1, -1],
    max: [1, 1, 1],
    patches: [
      {
        ...wall,
        origin: [-1, 0, -0.5],
        normal: [1, 0, 0],
        irradiance: [4 * Math.PI, 0, 0],
        albedo: [0.5, 0, 0],
      },
    ],
    blockers: [wall],
  } as const;
  const volume = new IrradianceVolume(device, { grid: room.grid, capacity: 2 });
  try {
    const joined = bakeIrradiance({ ...options, grid: [2, 1, 1] });
    close(sampleIrradiance(joined, [0.05, 0, 0], [-1, 0, 0])[0], 0.9);
    volume.load("lit", bakeIrradiance({ ...options, max: [0, 1, 1] }));
    volume.load("dark", bakeIrradiance({ ...options, min: [0, -1, -1] }));
    for (const [x, expected] of [
      [-0.05, 2],
      [0, 0],
      [0.05, 0],
    ]) {
      close((await volume.sample([x, 0, 0], [-1, 0, 0]))[0], expected);
    }
    volume.configure({ normalBias: 0.05 });
    close((await volume.sample([0, 0, 0], [-1, 0, 0]))[0], 2);
  } finally {
    volume.destroy();
  }
}
