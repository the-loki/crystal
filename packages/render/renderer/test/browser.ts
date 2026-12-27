import { type Batch, type Frame, type Mesh, Renderer, worldNoiseWGSL } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { projection } from "./projection.ts";

function matrix(x = 0, y = 0, z = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}
function check(condition: boolean, message: string) {
  if (!condition) throw Error(message);
}
async function pixels(device: GPUDevice, target: GPUTexture) {
  const buffer = device.createBuffer({
    size: 64 * 64 * 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  try {
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow: 256 }, [64, 64]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    return new Uint8Array(buffer.getMappedRange().slice(0));
  } finally {
    buffer.destroy();
  }
}
const quad = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [
      x * 0.5,
      y * 0.5,
      0,
      0,
      0,
      -1,
      x * 0.5 + 0.5,
      y * 0.5 + 0.5,
      1,
      1,
      1,
      1,
    ]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const base: Frame = {
  width: 64,
  height: 64,
  camera: { position: [0, 0, -1], viewProjection: projection() },
  batches: [],
  shadows: false,
  msaa: false,
};
function fixture(device: GPUDevice) {
  const format = "rgba8unorm";
  const renderer = new Renderer(device, format, {
    shadowSize: 512,
    surfaceWGSL: "s.albedo=vec3f(0); s.emission=vec3f(f.uv.x,0,time);",
  });
  const mesh = renderer.createMesh(quad);
  const target = device.createTexture({
    format,
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  return {
    mesh,
    renderer,
    async paint(overrides: Partial<Frame>) {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), { ...base, ...overrides });
      device.queue.submit([encoder.finish()]);
      return pixels(device, target);
    },
    destroy() {
      renderer.destroy();
      target.destroy();
    },
  };
}
type Scene = ReturnType<typeof fixture>;

async function visibility({ mesh, paint, renderer }: Scene) {
  const batch: Batch = {
    mesh,
    revision: 1,
    instances: [
      { model: matrix(4, 0, 0.5) },
      { model: matrix(0, 0, 0.5), tint: [1, 0, 0], emissive: 1 },
      { model: matrix(0, 0, -0.5) },
      { model: matrix(0, 0, 1.1) },
      { model: matrix(1.25, 0, 0.5) },
    ],
  };
  const rgba = await paint({ batches: [batch] });
  const stats = await renderer.readStats();
  const center = rgba.slice(32 * 260, 32 * 260 + 4);
  check(stats.visible === 2 && stats.instances === 5, JSON.stringify(stats));
  check(center[0] >= 128 && center[1] < 60 && center[2] < 60 && center[3] === 255, String(center));
  await paint({ batches: [batch] });
  check((await renderer.readStats()).uploadedBytes === 0, "Unchanged batch uploaded");
  batch.instances[1].model[12] = 4;
  batch.revision = 2;
  await paint({ batches: [batch] });
  const changed = await renderer.readStats();
  check(changed.uploadedBytes > 0 && changed.visible === 1, "Revision did not refresh instances");
  return { stats, center: [...center] };
}

function plain(mesh: Mesh): Batch {
  return { mesh, instances: [{ model: matrix(0.0078125, 0, 0.5), tint: [1, 0, 0], emissive: 1 }] };
}

async function antialias({ paint, mesh }: Scene) {
  const batches = [plain(mesh)];
  const standard = await paint({ batches, msaa: false });
  const smooth = await paint({ batches, msaa: true });
  const edge = (32 * 64 + 16) * 4;
  check(
    smooth[edge] !== standard[edge] && smooth[edge] > 20,
    "MSAA did not resolve the subpixel edge",
  );
  const empty = await paint({ batches: [], msaa: false });
  check(empty[3] === 255 && empty[2] > 20, "Missing sky");
}
async function workload({ mesh, paint, renderer }: Scene) {
  const models = Array.from({ length: 8193 }, (_, id) => ({
    model: matrix(id % 4 === 0 ? 0 : 4, 0, 0.5),
  }));
  const batch: Batch = { mesh, instances: models, revision: 0 };
  const batches = [plain(mesh), { mesh, instances: [] }, batch];
  await paint({ batches });
  const counts = await renderer.readStats();
  check(
    counts.visible === 2050 && counts.visibleByBatch.join(",") === "1,0,2049",
    "Wrong per-batch counts",
  );
  const blank = await paint({
    batches,
    camera: { position: [8, 0, -1], viewProjection: projection(-8) },
  });
  const culled = await renderer.readStats();
  check(
    culled.visibleByBatch.every((n) => n === 0) && culled.visible === 0,
    "Stale counters after camera move",
  );
  const empty = await paint({ batches: [] });
  check((await renderer.readStats()).visibleByBatch.length === 0, "Stale batches");
  check(
    empty.every((c, i) => c === blank[i]),
    "Invisible instances changed color",
  );
  return counts;
}

async function lighting({ mesh, paint }: Scene) {
  const batches: Batch[] = [{ mesh, instances: [{ model: matrix(0, 0, 0.5) }] }];
  const environment = {
    sunDirection: [0, 0, -1],
    sunColor: [0, 0, 0],
    ambient: [0, 0, 0],
    skyTop: [0, 0, 0],
    skyHorizon: [0, 0, 0],
    fogColor: [0, 0, 1],
    fogDensity: 0,
  } as const;
  const dark = await paint({ batches, environment });
  const lit = await paint({ batches, environment: { ...environment, sunColor: [2, 0, 0] } });
  const fog = await paint({ batches, environment: { ...environment, fogDensity: 5 } });
  const center = 32 * 260;
  check(
    dark[center] < 5 && lit[center] > 128 && lit[center + 1] < 5,
    "Direct light did not follow sun radiance",
  );
  check(fog[center + 2] > 150 && fog[center] < 5, "Distance fog did not saturate");
}

async function shadow({ mesh, paint, renderer }: Scene) {
  const batches: Batch[] = [
    { mesh, instances: [{ model: matrix(0, 0, 0.85) }, { model: matrix(1.6, 0, 0.05) }] },
  ];
  const environment = {
    sunDirection: [2, 0, -1],
    sunColor: [3, 3, 3],
    ambient: [0, 0, 0],
    skyTop: [0, 0, 0],
    skyHorizon: [0, 0, 0],
    fogDensity: 0,
    shadowCenter: [0, 0, 0.4],
    shadowRadius: 2,
  } as const;
  const lit = await paint({ batches, environment, shadows: false });
  const occluded = await paint({ batches, environment, shadows: true });
  const center = 32 * 260;
  check((await renderer.readStats()).visible === 1, "Off-camera caster visible");
  check(lit[center] > occluded[center] + 80, "Off-camera object did not cast a shadow");
  const edge = [
    { mesh, instances: [{ model: matrix(0, 0, 0.85) }, { model: matrix(1.6, 0.015, 0.05) }] },
  ];
  const shift = (offset: number) =>
    paint({
      batches: edge,
      shadows: true,
      environment: { ...environment, shadowCenter: [0, (offset * 4) / 512, 0.4] },
    });
  const baseline = await shift(0);
  const jittered = await shift(0.35);
  const difference = baseline.reduce((m, v, i) => Math.max(m, Math.abs(v - jittered[i])), 0);
  check(difference <= 1, `Shadow edge changed by ${difference} levels within one light texel`);
  const restored = await paint({ batches, environment, shadows: false });
  check(restored[center] === lit[center], "Stale shadow depth");
  return [lit[center], occluded[center], restored[center]];
}

async function bakedLight(device: GPUDevice, { mesh, paint }: Scene) {
  const texture = device.createTexture({
    format: "rgba8unorm",
    size: [1, 1],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  try {
    device.queue.writeTexture({ texture }, new Uint8Array([0, 255, 0, 255]), {}, [1, 1]);
    const batch: Batch = { mesh, instances: [{ model: matrix(0, 0, 0.5) }] };
    const environment = {
      sunColor: [0, 0, 0],
      skyTop: [0, 0, 0],
      skyHorizon: [0, 0, 0],
      ambient: [0, 0, 0],
      fogDensity: 0,
    } as const;
    const lit = await paint({
      batches: [{ ...batch, lightmap: texture.createView() }],
      environment,
    });
    const dark = await paint({ batches: [batch], environment });
    const center = 32 * 260;
    check(
      lit[center + 1] > 100 && lit[center] === 0 && dark[center + 1] === 0,
      "Light map missing or leaked to another batch",
    );
  } finally {
    texture.destroy();
  }
}

async function materials({ mesh, paint }: Scene) {
  const batch: Batch = { mesh, instances: [{ model: matrix(0, 0, 0.5), tint: [0.3, 0.2, 0.1] }] };
  const custom = await paint({ batches: [{ ...batch, surface: "custom" }], time: 1 });
  const center = 32 * 260;
  check(
    custom[center + 2] > 200 && custom[center + 1] < 70,
    "Surface shader did not supply blue emission",
  );
  const solid = await paint({ batches: [batch] });
  for (const surface of ["wood", "stone", "tile", "metal", "foliage", "water"] as const) {
    const changed = await paint({ batches: [{ ...batch, surface }] });
    check(
      changed.some((c, i) => Math.abs(c - solid[i]) > 1),
      `No pixel change for ${surface}`,
    );
  }
  const water: Batch = { ...batch, surface: "water" };
  const first = await paint({ batches: [water] });
  const second = await paint({ batches: [water], time: 1 });
  check(
    first.some((c, i) => Math.abs(c - second[i]) > 1),
    "Water did not animate",
  );
}

async function rejects(action: () => unknown, message: string) {
  try {
    await action();
  } catch (error) {
    check(error instanceof Error && error.message.includes(message), String(error));
    return;
  }
  throw Error(`Expected failure for ${message}`);
}

async function lifecycle({ mesh, renderer, paint }: Scene) {
  await rejects(
    () => renderer.createMesh({ ...quad, indices: new Uint32Array([0, 1, 4]) }),
    "index",
  );
  await rejects(() => paint({ width: 0 }), "size");
  await rejects(() => paint({ environment: { sunDirection: [0, 0, 0] } }), "direction");
  await rejects(
    () => paint({ batches: [{ mesh, instances: [{ model: matrix(Number.NaN) }] }] }),
    "finite",
  );
  mesh.destroy();
  mesh.destroy();
  await rejects(() => paint({ batches: [plain(mesh)] }), "destroyed");
  renderer.destroy();
  await rejects(() => renderer.readStats(), "destroyed");
}

async function outputFormats(device: GPUDevice) {
  const values = [];
  for (const format of ["rgba8unorm", "rgba8unorm-srgb", "bgra8unorm"] as const) {
    const renderer = new Renderer(device, format, { shadowSize: 64 });
    const target = device.createTexture({
      format,
      size: [64, 64],
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    try {
      const mesh = renderer.createMesh(quad);
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        ...base,
        batches: [plain(mesh)],
        shadows: true,
        msaa: true,
      });
      device.queue.submit([encoder.finish()]);
      const rgba = await pixels(device, target);
      values.push(rgba[32 * 260 + (format === "bgra8unorm" ? 2 : 0)]);
    } finally {
      target.destroy();
      renderer.destroy();
    }
  }
  check(
    values[0] > 120 && Math.max(...values) - Math.min(...values) <= 2,
    "Output color changed with the canvas format",
  );
}

async function exercise(device: GPUDevice) {
  const scene = fixture(device);
  try {
    const trace = await visibility(scene);
    await antialias(scene);
    await outputFormats(device);
    await lighting(scene);
    await materials(scene);
    await bakedLight(device, scene);
    const report = { ...trace, workload: await workload(scene), shadow: await shadow(scene) };
    await lifecycle(scene);
    return report;
  } finally {
    scene.destroy();
  }
}

export async function checkRenderer(device: GPUDevice) {
  device.pushErrorScope("validation");
  const [result] = await Promise.allSettled([exercise(device)]);
  const validation = await device.popErrorScope();
  if (validation) throw Error(validation.message);
  if (result.status === "rejected") throw result.reason;
  return result.value;
}

export async function checkMultipleViews(device: GPUDevice) {
  const owner = new Renderer(device, "rgba8unorm", { shadowSize: 32 });
  const alt = new Renderer(device, "rgba8unorm", {
    shadowSize: 32,
    skyWGSL: "return vec3f(0.0,0.0,1.0);",
  });
  const mesh = owner.createMesh(quad);
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  try {
    const encoder = device.createCommandEncoder();
    alt.render(encoder, target.createView(), {
      ...base,
      batches: [plain(mesh)],
      clipPlane: [1, 0, 0, 0],
    });
    device.queue.submit([encoder.finish()]);
    const data = await pixels(device, target);
    const left = (32 * 64 + 26) * 4;
    const right = (32 * 64 + 38) * 4;
    check(
      data[left] === 0 && data[left + 2] > 200 && data[right] > 100,
      "Custom sky, shared mesh or clip plane failed",
    );
    owner.destroy();
    await rejects(
      () =>
        alt.render(device.createCommandEncoder(), target.createView(), {
          ...base,
          batches: [plain(mesh)],
        }),
      "destroyed",
    );
  } finally {
    target.destroy();
    alt.destroy();
    owner.destroy();
  }
}

export async function checkTexture(device: GPUDevice) {
  const scene = fixture(device);
  const texture = device.createTexture({
    format: "rgba8unorm",
    size: [1, 1],
    usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
  });
  device.queue.writeTexture({ texture }, new Uint8Array([0, 255, 0, 255]), {}, [1, 1]);
  try {
    const batch: Batch = {
      mesh: scene.mesh,
      instances: [{ model: matrix(0, 0, 0.5), emissive: 1 }],
      albedoMap: texture.createView(),
    };
    const data = await scene.paint({ batches: [batch] });
    const i = 32 * 260;
    check(
      data[i] < 85 && data[i + 1] > 200 && data[i + 2] < 85,
      `Missing texture: ${data.slice(i, i + 4)}`,
    );
  } finally {
    scene.destroy();
    texture.destroy();
  }
}

export async function checkRendererBudget(device: GPUDevice) {
  const tooSmall = new Memory({ vram: 4000 });
  await rejects(
    () => new Renderer(device, "rgba8unorm", { memory: tooSmall, shadowSize: 32 }),
    "vram",
  );
  check(tooSmall.status().count === 0, "Failed initialization retained memory");
  const memory = new Memory({ vram: 4592 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  check(memory.status().vram.used === 4376, "Missing uniform, depth or material texture");
  const mesh = renderer.createMesh(quad);
  check(memory.status().vram.used === 4592, "Mesh or index allocation missing");
  await rejects(() => renderer.createMesh(quad), "vram");
  mesh.destroy();
  mesh.destroy();
  check(memory.status().vram.pending === 216, "Mesh released before GPU completion");
  await device.queue.onSubmittedWorkDone();
  check(memory.status().vram.used === 4376, "Stale mesh after GPU completion");
  renderer.destroy();
  renderer.destroy();
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Stale renderer allocation");
}

function budgetScene(device: GPUDevice, memory: Memory) {
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const mesh = renderer.createMesh(quad);
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  function draw(batches: Batch[], msaa = false) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), { ...base, batches, msaa });
    device.queue.submit([encoder.finish()]);
  }
  return {
    mesh,
    renderer,
    draw,
    destroy() {
      renderer.destroy();
      target.destroy();
    },
  };
}

export async function checkInstanceBudget(device: GPUDevice) {
  const memory = new Memory();
  const scene = budgetScene(device, memory);
  try {
    const batch: Batch = {
      mesh: scene.mesh,
      instances: Array(4096).fill({ model: matrix(4, 0, 0.5) }),
      revision: 1,
    };
    scene.draw([batch]);
    const full = memory.status();
    check(
      full.ram.peak >= 4096 * 96 && full.ram.used === 272,
      "Static instance upload retained its staging memory",
    );
    check(full.vram.used === 447032, "Missing instance buffers, draw arguments or depth");
    const small = plain(scene.mesh);
    scene.draw([small]);
    check(memory.status().vram.used === full.vram.used, "Single quiet frame discarded hot buffers");
    check(memory.status().ram.used === 368, "Small dynamic batch retained peak-sized staging");
    for (let i = 0; i < 35; i++) scene.draw([small]);
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === 21152, "Peak instance capacity retained");
    const stats = await scene.renderer.readStats();
    check(stats.visible === 1, "Lost draw count after shrinking");
    scene.draw([], true);
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === 135664, "MSAA color or depth allocation missing");
  } finally {
    scene.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Leaked draw or target memory");
}

export async function checkRendererPressure(device: GPUDevice) {
  const memory = new Memory({ ram: 368, vram: 23000 });
  const scene = budgetScene(device, memory);
  const one = plain(scene.mesh);
  const two = { ...one, instances: [...one.instances, ...one.instances] };
  try {
    await rejects(() => scene.draw([two]), "ram");
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === 4592, "Failed upload retained GPU buffers");
    scene.draw([one]);
    await rejects(() => scene.draw([one], true), "vram");
    await rejects(() => scene.renderer.readStats(), "ram");
    scene.draw([{ ...one, revision: 1 }]);
    check(memory.status().ram.used === 272, "Switching to static retained dynamic staging");
    check((await scene.renderer.readStats()).visible === 1, "Missing draw after pressure");
  } finally {
    scene.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Failed allocation leaked memory");
}

export async function checkMaterialBindings(device: GPUDevice) {
  const layout = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } }],
  });
  const data = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const group = device.createBindGroup({
    layout,
    entries: [{ binding: 0, resource: { buffer: data } }],
  });
  const renderer = new Renderer(device, "rgba8unorm", {
    shadowSize: 16,
    material: { layout, group, code: "@group(3) @binding(0) var<uniform> glow:vec4f;" },
    surfaceWGSL: "s.albedo=vec3f(0);s.emission=glow.rgb;",
  });
  const mesh = renderer.createMesh(quad);
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  try {
    device.queue.writeBuffer(data, 0, new Float32Array([0, 1, 0, 0]));
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      ...base,
      batches: [{ surface: "custom", mesh, instances: [{ model: matrix() }] }],
    });
    device.queue.submit([encoder.finish()]);
    const rgba = await pixels(device, target);
    const i = (32 * 64 + 32) * 4;
    check(rgba[i + 1] > rgba[i] + 100, "Custom material uniform was not bound");
  } finally {
    target.destroy();
    renderer.destroy();
    data.destroy();
  }
}

export async function checkRoughGrazing(device: GPUDevice) {
  const scene = fixture(device);
  try {
    const verts = quad.vertices.slice();
    for (let i = 0; i < verts.length; i += 12) verts.set([0, 1, 0], i + 3);
    const mesh = scene.renderer.createMesh({ vertices: verts, indices: quad.indices });
    const rgba = await scene.paint({
      batches: [{ mesh, instances: [{ model: matrix(), tint: [1, 0.012, 0.008], roughness: 1 }] }],
      environment: { sunColor: [0, 0, 0], ambient: [0.52, 0.52, 0.52], fogDensity: 0 },
    });
    const center = (32 * 64 + 32) * 4;
    check(
      rgba[center] > rgba[center + 1] + 88,
      "Rough surfaces turned into white mirrors at grazing angles",
    );
  } finally {
    scene.destroy();
  }
}

export {
  checkMotion,
  checkMotionBudget,
  checkMotionIdentity,
  checkMotionPerspective,
  checkMotionValidation,
  checkMotionVisibility,
  checkRelativeMotion,
  checkSkinMotion,
} from "./motion.ts";

export {
  checkLayeredOcclusion,
  checkOcclusion,
  checkOcclusionBudget,
  checkOcclusionCasters,
  checkOcclusionChanges,
  checkOcclusionEdges,
  checkOcclusionWorkload,
  checkRelativeOcclusion,
  checkReverseZLayers,
} from "./occlusion.ts";

export async function checkStableAttachments(device: GPUDevice) {
  const format = "rgba8unorm";
  const target = device.createTexture({
    size: [67, 45],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const view = target.createView();
  const memory = new Memory();
  const create = GPUTexture.prototype.createView;
  let views = 0;
  GPUTexture.prototype.createView = function (options) {
    views++;
    return create.call(this, options);
  };
  try {
    for (const motion of [false, true]) {
      const renderer = new Renderer(device, format, { memory, motion, shadowSize: 8 });
      const draw = (msaa: boolean) => {
        const encoder = device.createCommandEncoder();
        renderer.render(encoder, view, { ...base, width: 67, height: 45, msaa });
        device.queue.submit([encoder.finish()]);
      };
      try {
        for (const msaa of motion ? [false] : [true, false, true]) {
          draw(msaa);
          const first = views;
          for (let i = 0; i < 8; i++) draw(msaa);
          check(views === first, `Stable attachments created ${views - first} views`);
        }
      } finally {
        renderer.destroy();
      }
    }
  } finally {
    GPUTexture.prototype.createView = create;
    target.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Attachment views kept allocations alive");
  }
}

export async function checkScreenInputs(device: GPUDevice) {
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const rejects = (renderer: Renderer) => {
    let rejected = false;
    try {
      renderer.screenInputs();
    } catch {
      rejected = true;
    }
    check(rejected, "Sampled depth must be recorded and retained");
  };
  const draw = (renderer: Renderer, additions: Partial<Frame>) => {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), { ...base, ...additions });
    device.queue.submit([encoder.finish()]);
  };
  const plain = new Renderer(device, "rgba16float", { shadowSize: 4 });
  const depth = new Renderer(device, "rgba16float", { shadowSize: 4, sampleDepth: true });
  const motion = new Renderer(device, "rgba16float", { shadowSize: 4, motion: true });
  try {
    rejects(depth);
    draw(plain, {});
    rejects(plain);
    for (const msaa of [true, false]) {
      draw(depth, { msaa, shadows: true, environment: { exposure: 2, sunColor: [7, 8, 9] } });
      const input = depth.screenInputs();
      check(
        input.depth.format === "depth32float" &&
          Boolean(input.depth.usage & GPUTextureUsage.TEXTURE_BINDING) &&
          input.depth.sampleCount === (msaa ? 4 : 1),
        "Cannot bind the original depth samples",
      );
      check(
        input.preExposure === 2 && input.sunColor[2] === 9 && !!input.shadow && !input.lights,
        "Screen inputs were detached from the frame",
      );
      check(
        input.depth === depth.screenInputs().depth,
        "Fetching the current depth created a copy",
      );
    }
    draw(motion, { jitter: [0.25, -0.5] });
    const frame = motion.screenInputs();
    check(
      frame.depth === motion.temporalInputs().depth && !frame.shadow,
      "Temporal and screen-space passes must share one depth image",
    );
    check(
      frame.camera.viewProjection[12] === 0.5 / 64 && frame.camera.viewProjection[13] === 1 / 64,
      "Expected the projection used on the GPU",
    );
  } finally {
    plain.destroy();
    depth.destroy();
    motion.destroy();
    target.destroy();
  }
  rejects(motion);
}

export async function checkOverlayFailure(device: GPUDevice) {
  const format = "rgba8unorm";
  const renderer = new Renderer(device, format);
  const target = device.createTexture({
    size: [64, 64],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const encoder = device.createCommandEncoder();
  const failure = Error("Overlay aborted");
  try {
    let caught = false;
    try {
      renderer.render(encoder, target.createView(), {
        ...base,
        overlay: () => {
          throw failure;
        },
      });
    } catch (error) {
      caught = error === failure;
    }
    check(caught, "Overlay failure was swallowed");
    encoder.finish();
  } finally {
    target.destroy();
    renderer.destroy();
  }
}
export {
  checkCustomFootprint,
  checkFrameSurfaceParams,
  checkInstanceParameter,
  checkMaterialPrograms,
  checkPBRChannels,
  checkPBRLifecycle,
  checkPBRMask,
  checkPBRNormals,
  checkPBRStandardShadow,
  checkPBRVariant,
  checkSurfaceData,
  clearCoat,
  materialSampler,
  transparentGlass,
} from "./material.ts";
export { checkIndirectMesh } from "./pull.ts";

export async function checkWorldNoiseSurface(device: GPUDevice) {
  const renderer = new Renderer(device, "rgba8unorm", {
    shadowSize: 8,
    surfaceWGSL: (variant) => ({
      functions:
        worldNoiseWGSL +
        `
       fn swatch(coord:vec2f)->f32{
         return ${variant === "plain" ? "0." : "textureSampleLevel(tangentMap,materialSampler,coord,0.).b"};
       }`,
      body: `
      let y=floor(f.uv.y*64.);
      let q=vec2f(30195.+y,-95781.-y*.53125);
      let gap=abs(worldNoise(q-vec2f(.00196,0.))-worldNoise(q+vec2f(.00196,0.)));
      s.albedo=vec3f(0.);
      s.emission=vec3f(gap*100.,worldNoise(q),swatch(f.uv)+0.01*length(worldDx+worldDy));`,
    }),
  });
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const mesh = renderer.createMesh(quad);
  const paint = renderer.createMaterial();
  try {
    for (const mapped of [false, true]) {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        ...base,
        environment: {
          ambient: [0, 0, 0],
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
          sunColor: [0, 0, 0],
          fogDensity: 0,
        },
        batches: [
          {
            mesh,
            ...(mapped ? { pbr: paint } : {}),
            surface: "custom",
            instances: [{ model: matrix(0, 0, 0.5) }],
          },
        ],
      });
      device.queue.submit([encoder.finish()]);
      const image = await pixels(device, target);
      const elevations = new Set<number>();
      for (let y = 18; y < 46; y++) {
        const i = (64 * y + 32) * 4;
        check(image[i] < 38, `Lattice edge discontinuity: ${image[i]}`);
        check(mapped ? image[i + 2] > 185 : image[i + 2] < 48, "Wrong custom map variant");
        elevations.add(image[i + 1]);
      }
      check(elevations.size > 14, "Large world coordinates lost local variation");
    }
  } finally {
    paint.destroy();
    renderer.destroy();
    target.destroy();
  }
}
export { transparentOrder } from "./material.ts";
