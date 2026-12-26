import { ForwardPlus, type Light, type LightOptions } from "@crystal/lights";
import { type Batch, Renderer, type RendererOptions } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { VirtualShadows } from "@crystal/shadows";

function check(condition: boolean, reason: string) {
  if (!condition) throw Error(reason);
}

function matrix(x = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]);
}
const base = {
  type: "point",
  position: [0, 0, 0.4],
  color: [1, 0, 0],
  intensity: 0.3,
  radius: 0.4,
} as const;
const quad = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [x, y, 0.7, 0, 0, -1, 0, 0, 1, 1, 1, 1]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const center = 32 * 260;
const environment = {
  sunColor: [0, 0, 0],
  ambient: [0, 0, 0],
  skyTop: [0, 0, 0],
  skyHorizon: [0, 0, 0],
  fogDensity: 0,
} as const;

function scene(device: GPUDevice, settings: LightOptions = {}, extra: RendererOptions = {}) {
  const lights = new ForwardPlus(settings);
  const memory = extra.memory ?? new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { lights, memory, shadowSize: 32, ...extra });
  const mesh = renderer.createMesh(quad);
  const batch: Batch = { mesh, instances: [{ model: matrix() }], revision: 1 };
  const batches = [batch];
  if (extra.occlusion) {
    const model = matrix(0.75);
    model[0] = 0.2;
    model[5] = 0.2;
    model[14] = -0.2;
    batches.push({ mesh, instances: [{ model }], occluder: true, castShadow: false });
  }
  const pixels = device.createBuffer({
    size: 64 * 256,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  async function paint(
    items?: readonly Light[],
    x = 0,
    width = 64,
    height = 64,
    projection = matrix(x),
    msaa = false,
  ) {
    if (items) lights.setLights(items);
    const target = device.createTexture({
      format: "rgba8unorm",
      size: [width, height],
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    try {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        width,
        height,
        camera: { position: [-x, 0, -1], viewProjection: projection },
        batches,
        environment,
        msaa,
        shadows: Boolean(extra.shadow),
        ...(extra.motion ? { jitter: [0.25, -0.25] as const } : {}),
      });
      encoder.copyTextureToBuffer({ texture: target }, { buffer: pixels, bytesPerRow: 256 }, [
        width,
        height,
      ]);
      device.queue.submit([encoder.finish()]);
      await pixels.mapAsync(GPUMapMode.READ);
      const data = new Uint8Array(pixels.getMappedRange().slice(0));
      pixels.unmap();
      return data;
    } finally {
      target.destroy();
    }
  }
  return {
    lights,
    memory,
    renderer,
    paint,
    batch,
    async destroy() {
      pixels.destroy();
      renderer.destroy();
      renderer.destroy();
      await device.queue.onSubmittedWorkDone();
      check(memory.status().count === 0, "Retained local lighting buffers");
    },
  };
}

export async function checkPointLights(device: GPUDevice) {
  const world = scene(device);
  try {
    const dark = await world.paint([]);
    const lit = await world.paint([base]);
    check(
      dark[center] < 4 && lit[center] > 145 && lit[center + 1] === 0,
      "Point light did not shade the surface",
    );
    check(
      lit[center + 4 * 8] < lit[center] && lit[center + 4 * 14] === 0,
      "Invalid radial falloff",
    );
    const stats = await world.lights.readStats();
    check(
      stats.tiles === 16 && stats.activeTiles === 4 && stats.references === 4,
      "Candidate sphere did not cover four tiles",
    );
    const moved = await world.paint(undefined, 0.5);
    check(
      moved[center + 16 * 4] > 145 && moved[center] === 0,
      "The tile list did not follow the camera",
    );
    await world.paint(undefined, 2);
    check(
      (await world.lights.readStats()).activeTiles === 0,
      "Off-screen light remained in the lists",
    );
    const blank = await world.paint([]);
    check(
      blank[center] === 0 && (await world.lights.readStats()).references === 0,
      "Removed lights retained GPU state",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkSpotLights(device: GPUDevice) {
  const world = scene(device);
  const spot: Light = {
    ...base,
    type: "spot",
    radius: 0.8,
    direction: [0, 0, 2],
    color: [0, 1, 0],
    innerAngle: 0.1,
    outerAngle: 0.35,
  };
  try {
    const focused = await world.paint([spot]);
    const i = center + 1;
    check(
      focused[i] > 145 &&
        focused[i + 8] > 20 &&
        focused[i + 8] < focused[i] - 20 &&
        focused[i + 20] === 0,
      "Missing spot center, penumbra or outer cut",
    );
    check((await world.lights.readStats()).references === 4, "Cone bound is not tight enough");
    const away = await world.paint([{ ...spot, direction: [0, 0, -1] }]);
    check(away[i] === 0, "Backwards spotlight illuminated a receiver");
    await world.paint([{ ...spot, direction: [1, 0, 0], position: [1.01, 0, 0.4] }]);
    check(
      (await world.lights.readStats()).references === 0,
      "Spot cone outside the view remained active",
    );
    const edge = await world.paint([{ ...base, position: [0.96, -0.95, 0.4] }], 0, 51, 37);
    const stats = await world.lights.readStats();
    check(
      stats.columns === 4 && stats.rows === 3 && edge[36 * 256 + 50 * 4] > 130,
      "Partial tile at screen edge lost its light",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkLightOverflow(device: GPUDevice) {
  const world = scene(device, { maxLights: 1100, maxPerTile: 2 });
  const green: Light = { ...base, color: [0, 1, 0] };
  const blue: Light = { ...base, color: [0, 0, 1] };
  const outside: Light = { ...base, position: [3, 0, 0] };
  try {
    const order = [
      ...Array<Light>(31).fill(outside),
      base,
      ...Array<Light>(32).fill(outside),
      green,
      ...Array<Light>(1023).fill(blue),
    ];
    const rendered = await world.paint(order);
    const stats = await world.lights.readStats();
    check(
      stats.maxCandidates === 1025 &&
        stats.overflowTiles === 4 &&
        stats.dropped === 4092 &&
        stats.references === 8,
      "Incorrect tile overflow counters across light chunks",
    );
    check(
      rendered[center] > 145 && rendered[center + 1] > 145 && rendered[center + 2] === 0,
      "Tile capacity did not preserve input order",
    );
    const again = await world.paint();
    check(
      again.every((value, index) => value === rendered[index]),
      "Tile overflow changed between frames",
    );
    const sorted = await world.paint(order.reverse());
    check(
      sorted[center] === 0 && sorted[center + 1] === 0 && sorted[center + 2] > 145,
      "New lights did not win priority",
    );
    await world.paint([]);
    const empty = await world.lights.readStats();
    check(
      empty.maxCandidates === 0 && empty.overflowTiles === 0 && empty.dropped === 0,
      "Stale overflow counters",
    );
  } finally {
    await world.destroy();
  }
}

async function rejects(action: () => unknown, reason: string) {
  try {
    await action();
  } catch (error) {
    if (error instanceof Error && (error.name === reason || error.message.includes(reason))) return;
    throw error;
  }
  throw Error(`Expected failure ${reason}`);
}

export async function checkLampBudget(device: GPUDevice) {
  const shadow = new VirtualShadows({ maxLevel: 0, pageSize: 16 });
  const memory = new Memory({ vram: 50000 });
  const world = scene(device, { maxLights: 2 }, { memory, shadow });
  const held = memory.reserve("Busy", { vram: 30000 });
  try {
    await rejects(() => world.lights.readStats(), "frame");
    await rejects(() => world.paint([base]), "BudgetError");
    check(
      shadow.stats().resident === 0,
      "Unsubmitted shadow pages remained after the light budget failed",
    );
    held.release();
    await world.paint();
    await shadow.collect();
    check(
      shadow.stats().writes === 1,
      "Missing root page after recovering from light budget pressure",
    );
    await device.queue.onSubmittedWorkDone();
    const room = memory.reserve("Full", {
      vram: memory.status().vram.limit - memory.status().vram.used,
    });
    await rejects(() => world.lights.readStats(), "BudgetError");
    try {
      const off = await world.paint([]);
      check(off[center] === 0, "Deactivating lights at full budget failed");
    } finally {
      room.release();
    }
    await device.queue.onSubmittedWorkDone();
    await world.paint([base]);
    check(
      (await world.lights.readStats()).references === 4,
      "Counters were lost after denied readback",
    );
  } finally {
    held.release();
    await world.destroy();
  }
  await rejects(() => world.lights.readStats(), "detached");
}

export async function checkCombinedLighting(device: GPUDevice) {
  for (const motion of [false, true]) await combinedLighting(device, motion);
}

async function combinedLighting(device: GPUDevice, motion: boolean) {
  const layout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } }],
  });
  const accent = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const group = device.createBindGroup({
    layout,
    entries: [{ binding: 0, resource: { buffer: accent } }],
  });
  device.queue.writeBuffer(accent, 0, new Float32Array([0, 0, 1, 0]));
  const shadow = new VirtualShadows({ maxLevel: 2, pageSize: 32 });
  const world = scene(
    device,
    { tileSize: 8 },
    {
      motion,
      occlusion: motion,
      shadow,
      material: { code: "@group(3) @binding(0) var<uniform> accent:vec4f;", layout, group },
      surfaceWGSL: "s.emission=accent.rgb;",
    },
  );
  world.batch.surface = "custom";
  if (motion) world.batch.pbr = world.renderer.createMaterial({ alphaCutoff: 0.5 });
  try {
    const data = await world.paint([base]);
    await shadow.collect();
    check(
      data[center] > 140 && data[center + 1] === 0 && data[center + 2] > 130,
      "Custom material or local light missing",
    );
    check(shadow.stats().feedback > 0, "Light tiles suppressed shadow feedback");
    if (motion)
      check(
        (await world.renderer.readStats()).occlusionLevels === 6,
        "Missing hierarchy with lights and virtual shadows",
      );
    const smaller = await world.paint(undefined, 0, 31, 31);
    const middle = 15 * 260;
    check(
      smaller[middle] > 140 && smaller[middle + 2] > 130,
      "Resize left stale lighting bindings",
    );
  } finally {
    accent.destroy();
    await world.destroy();
  }
}

export async function checkPerspectiveLights(device: GPUDevice) {
  const world = scene(device, { tileSize: 32 });
  const depth = 10 / 9.9;
  const projection = new Float32Array([
    1.7,
    0,
    0,
    0,
    0,
    1.7,
    0,
    0,
    0,
    0,
    depth,
    1,
    0,
    0,
    depth * 0.9,
    1,
  ]);
  const paint = (items: Light[]) => world.paint(items, 0, 64, 64, projection, true);
  try {
    const data = await paint([base]);
    check(data[center] > 145, "Perspective light failed under MSAA");
    const unlit = await paint([
      { ...base, position: [0, 0, -2] },
      { ...base, position: [0, 0, 10] },
      { ...base, intensity: 0 },
    ]);
    check(
      unlit[center] === 0 && (await world.lights.readStats()).references === 0,
      "Near, far or disabled lights were not rejected",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkScreenLighting(device: GPUDevice) {
  const shadow = new VirtualShadows({ maxLevel: 2, pageSize: 8, capacity: 4 });
  const world = scene(device, { tileSize: 16, maxPerTile: 8 }, { shadow, sampleDepth: true });
  const result = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const out = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    for (const active of [true, false, true]) {
      await world.paint(active ? [base] : []);
      const { shadow: sun, lights } = world.renderer.screenInputs();
      if (!sun || !lights) throw Error("No sampled shadows or lights");
      check(sun.entries.length === 3, "Screen shading must not write virtual shadow requests");
      const code =
        sun.wgsl +
        lights.wgsl +
        `
        @group(0) @binding(0) var<storage,read_write> out:array<f32>;
        @compute @workgroup_size(1) fn probe(){
          let offset = tileOffset(vec2u(32,32));
          out[0]=0.;
          if(tileCount(offset)>0u) {out[0]=tileLamp(offset,0u).powerInner.r;}
          out[1]=sunVisibility(vec2f(0.5),0.);
        }`;
      const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code }) },
      });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 0, resource: { buffer: result } }, ...lights.entries],
        }),
      );
      pass.setBindGroup(
        1,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(1),
          entries: [...sun.entries],
        }),
      );
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(result, 0, out, 0, 8);
      device.queue.submit([encoder.finish()]);
      await out.mapAsync(GPUMapMode.READ);
      const [intensity, visible] = new Float32Array(out.getMappedRange());
      out.unmap();
      check(
        Math.abs(intensity - (active ? base.intensity : 0)) < 0.001 && visible === 1,
        "Unexpected lighting on the screen pass",
      );
    }
  } finally {
    result.destroy();
    out.destroy();
    await world.destroy();
  }
}
