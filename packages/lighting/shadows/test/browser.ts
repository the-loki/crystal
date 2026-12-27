import { Catalog } from "@crystal/agent";
import { type GPUFrame, openGPU } from "@crystal/gpu";
import { type Batch, type Environment, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { type ShadowOptions, VirtualShadows } from "@crystal/shadows";
import { shadowOperations } from "@crystal/shadows/agent";

function matrix(x = 0, y = 0, z = 0, width = 1, height = 1) {
  return new Float32Array([width, 0, 0, 0, 0, height, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}
function check(value: boolean, reason: string) {
  if (!value) throw Error(reason);
}
const quad = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [x * 0.5, y * 0.5, 0, 0, 0, -1, 0, 0, 1, 1, 1, 1]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const environment = {
  sunDirection: [2, 0, -1],
  sunColor: [3, 3, 3],
  ambient: [0, 0, 0],
  skyTop: [0, 0, 0],
  skyHorizon: [0, 0, 0],
  fogDensity: 0,
  shadowCenter: [0, 0, 0.4],
  shadowRadius: 2,
  shadowBias: 0.001,
} as const;
const center = 32 * 260;

export async function checkSunDepth(device: GPUDevice) {
  for (const shadow of [undefined, new VirtualShadows({ pageSize: 32, maxLevel: 0 })]) {
    const renderer = new Renderer(device, "rgba8unorm", {
      sampleDepth: true,
      shadowSize: 32,
      ...(shadow && { shadow }),
    });
    const mesh = renderer.createMesh(quad);
    const target = device.createTexture({
      size: [8, 8],
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const output = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const pixels = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = device.createCommandEncoder();
      // At z = 4 and 6 the overlapping casters project to 0.25 and 0.75.
      // The other two are outside the light, and all four are off camera.
      renderer.render(encoder, target.createView(), {
        width: 8,
        height: 8,
        msaa: false,
        camera: { position: [0, 0, 2], viewProjection: matrix() },
        environment: { sunDirection: [0, 0, 3], shadowCenter: [0, 0, 5], shadowRadius: 1 },
        batches: [{ mesh, instances: [6, 4, 2, 8].map((z) => ({ model: matrix(0, 0, z) })) }],
      });
      const { lightProjection: m, shadow: sun } = renderer.screenInputs();
      const project = (z: number) => m[10] * z + m[14];
      check(
        project(7) === 1 && project(5) === 0.5 && project(3) === 0,
        "Sun must project near to one and far to zero",
      );
      if (!sun) throw Error("Missing screen shadow sampling");
      const code =
        sun.wgsl +
        `
        @group(0) @binding(0) var<storage,read_write> data:vec4f;
        @compute @workgroup_size(1) fn probe(){
          data=vec4f(sunVisibility(vec2f(0.5),0.749),
                     sunVisibility(vec2f(0.5),0.75),
                     sunVisibility(vec2f(0.5),1.0),
                     sunVisibility(vec2f(0.9),0.0));
        }`;
      const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code }) },
      });
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 0, resource: { buffer: output } }],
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
      encoder.copyBufferToBuffer(output, 0, pixels, 0, 16);
      device.queue.submit([encoder.finish()]);
      await pixels.mapAsync(GPUMapMode.READ);
      const [behind, on, front, empty] = new Float32Array(pixels.getMappedRange());
      pixels.unmap();
      check(
        behind === 0 && on === 1 && front === 1 && empty === 1,
        "Sun depth leaked through a blocker or shadowed an empty texel",
      );
    } finally {
      pixels.destroy();
      output.destroy();
      target.destroy();
      mesh.destroy();
      renderer.destroy();
    }
  }
}

function scene(device: GPUDevice, options: ShadowOptions, eyeZ = -1, surfaceWGSL = "") {
  const memory = new Memory({ vram: 4 * 1024 * 1024 });
  const shadow = new VirtualShadows(options);
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadow, surfaceWGSL });
  const mesh = renderer.createMesh(quad);
  const ground: Batch = { mesh, instances: [{ model: matrix(0, 0, 0.85, 1.8, 1.8) }], revision: 0 };
  const obstacle: Batch = { mesh, instances: [{ model: matrix(1.6, 0, 0.05) }] };
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pixels = device.createBuffer({
    size: 64 * 256,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  function submit(
    shadows = true,
    batches = [ground, obstacle],
    overrides: Partial<Environment> = {},
    msaa = false,
    mode: "render" | "pixels" | "discard" = "render",
  ) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      width: 64,
      height: 64,
      camera: { position: [0, 0, eyeZ], viewProjection: matrix() },
      batches,
      environment: { ...environment, ...overrides },
      msaa,
      shadows,
    });
    if (mode === "pixels")
      encoder.copyTextureToBuffer(
        { texture: target },
        { buffer: pixels, bytesPerRow: 256 },
        [64, 64],
      );
    if (mode !== "discard") device.queue.submit([encoder.finish()]);
  }
  async function paint(
    shadows = true,
    batches = [ground, obstacle],
    overrides: Partial<Environment> = {},
    collect = true,
    msaa = false,
  ) {
    submit(shadows, batches, overrides, msaa, "pixels");
    if (collect) await shadow.collect();
    await pixels.mapAsync(GPUMapMode.READ);
    const data = new Uint8Array(pixels.getMappedRange().slice(0));
    pixels.unmap();
    return data;
  }
  return {
    submit,
    paint,
    shadow,
    renderer,
    ground,
    obstacle,
    memory,
    async destroy() {
      pixels.destroy();
      target.destroy();
      renderer.destroy();
      renderer.destroy();
      await device.queue.onSubmittedWorkDone();
      check(memory.status().count === 0, "Virtual shadows retained resources");
    },
  };
}

export async function checkRootShadow(device: GPUDevice) {
  const world = scene(device, { pageSize: 64, maxLevel: 3, capacity: 1 });
  try {
    const lit = await world.paint(false);
    const shade = await world.paint();
    check(lit[center] > shade[center] + 75, "The root failed to cast a shadow");
    check(
      (await world.renderer.readStats()).visible === 1,
      "The off-camera caster was rendered in the scene",
    );
    check(world.shadow.stats().writes === 1, "Root page missing");
    const repeat = await world.paint();
    check(
      repeat[center] === shade[center] && world.shadow.stats().writes === 0,
      "Static root not reused",
    );
    check(world.shadow.stats().fallback > 0, "Fine requests did not use the root");
    const lifted = await world.paint(true, undefined, { shadowBias: 0.12 });
    check(
      lifted[center] === lit[center] && world.shadow.stats().writes === 0,
      "A positive bias should lift the receiver without redrawing depth",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkShadowRefinement(device: GPUDevice) {
  const world = scene(device, { maxLevel: 2, capacity: 17, pageSize: 32, maxWrites: 1 });
  const reference = scene(device, { maxLevel: 0, capacity: 1, pageSize: 128 });
  try {
    const coarse = await world.paint();
    const count = world.shadow.stats().feedback;
    check(count > 1, "No visible receivers requested detail");
    let refined = coarse;
    for (let i = 0; i < count; i++) {
      refined = await world.paint();
      check(world.shadow.stats().writes === 1, "Refinement did not honor one page per frame");
    }
    const full = world.shadow.stats();
    check(
      full.resident === count + 1 && full.fallback === 0,
      "Not all requested pages became resident",
    );
    const cached = await world.paint();
    check(
      cached.every((n, i) => n === refined[i]) && world.shadow.stats().writes === 0,
      "Static pages were redrawn",
    );
    const expected = await reference.paint();
    let coarseError = 0,
      refinedError = 0;
    for (let i = 0; i < expected.length; i += 4) {
      coarseError += Math.abs(coarse[i] - expected[i]);
      refinedError += Math.abs(refined[i] - expected[i]);
    }
    check(
      coarseError > 100 && refinedError < coarseError * 0.1,
      "Detailed page filtering or border projection diverges from equal-resolution depth",
    );
  } finally {
    await world.destroy();
    await reference.destroy();
  }
}

export async function checkShadowChanges(device: GPUDevice) {
  const world = scene(device, { pageSize: 32, maxLevel: 4, capacity: 64, maxWrites: 64 });
  const { shadow, obstacle, ground } = world;
  const moved = 16 * 256 + 32 * 4;
  obstacle.instances[0].model = matrix(1.6, 0, 0.05, 0.6, 0.34);
  try {
    await world.paint();
    const original = await world.paint();
    check(original[moved] > original[center] + 75, "Initial shadow missing");
    await world.paint();
    check(shadow.stats().writes === 0, "Stationary dynamic caster triggered redraw");
    obstacle.instances[0].model[13] = 0.5;
    const changed = await world.paint();
    check(changed[center] > changed[moved] + 75, "Old or new position retained stale depth");
    const local = shadow.stats();
    check(
      local.writes > 1 && local.writes < local.resident,
      "Moving object invalidated unrelated pages",
    );
    const removed = await world.paint(true, [ground]);
    check(removed[moved] > changed[moved] + 75, "Disappearing caster left a shadow");
    const relit = await world.paint(true, [ground, obstacle], { sunDirection: [-2, 0, -1] });
    check(relit[moved] > changed[moved] + 55, "Stale shadow after light change");
    check(
      shadow.stats().resident === 1 && shadow.stats().invalidated > 1,
      "Old projection remained mapped",
    );
    await world.paint(true, [ground, obstacle], { sunDirection: [-2, 0, -1] });
    shadow.invalidate();
    await world.paint(true, [ground, obstacle], { sunDirection: [-2, 0, -1] });
    check(shadow.stats().resident === 1, "Explicit invalidation left fine pages mapped");
  } finally {
    await world.destroy();
  }
}

export async function checkShadowFeedback(device: GPUDevice) {
  const world = scene(device, { pageSize: 48, maxLevel: 4, capacity: 4, maxWrites: 2 });
  try {
    const lit = await world.paint(false, undefined, {}, false, true);
    for (let n = 0; n < 7; n++) {
      const result = await world.paint(true, undefined, {}, false, true);
      check(result[center] + 65 < lit[center], "A page transition left a missing shadow");
    }
    const stats = world.shadow.stats();
    check(
      stats.resident === 4 && stats.feedback > 4 && stats.writes === 0,
      "Automatic feedback failed to converge",
    );
    check(
      stats.fallback === stats.feedback && stats.maxResidentLevel > 0 && stats.maxResidentLevel < 4,
      "Small pool failed to serve requests from intermediate parent pages",
    );
    check(stats.feedbackErrors === 0, "Asynchronous shadow feedback failed");
    await world.shadow.collect();
  } finally {
    await world.destroy();
  }
}

export async function checkReceiverFeedback(device: GPUDevice) {
  for (const msaa of [false, true]) {
    const settings = {
      pageSize: 32,
      maxLevel: 4,
      capacity: 64,
      maxWrites: 64,
      feedback: "depth",
    } as const;
    const world = scene(device, settings);
    const { ground, paint, shadow } = world;
    const flat = { sunDirection: [1, 0, 0.05] as const, shadowRadius: 1.25 };
    const face: Batch = {
      mesh: ground.mesh,
      instances: [{ model: matrix(0, 0, 0.14, 0.56, 0.6) }],
    };
    try {
      const visible = await paint(true, [ground], flat, true, msaa);
      const requested = shadow.stats().feedback;
      check(requested > 0, "Opaque depth requested no pages");
      const both = await paint(true, [face, ground], flat, true, msaa);
      check(shadow.stats().feedback === requested, "Hidden geometry consumed shadow demand");
      check(
        both.every((v, i) => v === visible[i]),
        "Covered geometry changed receiver shading",
      );
      await paint(true, [face], flat, true, msaa);
      check(shadow.stats().feedback > 0, "Uncovering the far receiver lost its demand");
      await paint(true, [], flat, true, msaa);
      check(shadow.stats().feedback === 0, "Clear depth requested shadow pages");
      await paint(true, [{ ...face, transparent: true }], flat, true, msaa);
      check(shadow.stats().feedback === 0, "Translucent geometry modified opaque feedback");
      check(shadow.stats().feedbackSource === "depth", "Depth route was not observable");
      const dark = await paint(true);
      const bright = await paint(false);
      check(dark[center] + 65 < bright[center], "Depth route lost the root shadow");
    } finally {
      await world.destroy();
    }
  }
}

export async function checkShadowBudget(device: GPUDevice) {
  const shadow = new VirtualShadows({ pageSize: 32, maxLevel: 3, capacity: 4 });
  const memory = new Memory({ vram: 1024 });
  let denied = false;
  try {
    new Renderer(device, "rgba8unorm", { memory, shadow });
  } catch (error) {
    denied = error instanceof Error && error.name === "BudgetError";
  }
  check(denied && memory.status().count === 0, "Failed shadow initialization leaked memory");
  const large = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory: large, shadow });
  try {
    const estimate = large.status().vram.used;
    check(
      estimate > 20000 && estimate < 50000,
      "Virtual pages allocated a duplicate full depth map",
    );
    let duplicate = false;
    try {
      new Renderer(device, "rgba8unorm", { memory: large, shadow });
    } catch (error) {
      duplicate = error instanceof Error && error.message.includes("attached");
    }
    check(
      duplicate && large.status().vram.used === estimate,
      "Views accidentally shared a shadow cache",
    );
  } finally {
    renderer.destroy();
  }
  check(large.status().vram.pending > 0, "Shadow storage retired before GPU completion");
  await device.queue.onSubmittedWorkDone();
  check(large.status().count === 0, "Shadow buffers leaked");
}

export async function checkShadowHistoryPressure(device: GPUDevice) {
  const shadow = new VirtualShadows({ maxLevel: 0, pageSize: 16 });
  const memory = new Memory({ ram: 388 });
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadow });
  const mesh = renderer.createMesh(quad);
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const one: Batch = { mesh, instances: [{ model: matrix(0, 0, 0.5) }], revision: 1 };
  function draw(batches: Batch[]) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      width: 64,
      height: 64,
      msaa: false,
      camera: { position: [0, 0, -1], viewProjection: matrix() },
      environment,
      batches,
    });
    device.queue.submit([encoder.finish()]);
  }
  try {
    const baseline = memory.status().ram.used;
    let failed = false;
    try {
      draw([one, one]);
    } catch (error) {
      failed = error instanceof Error && error.name === "BudgetError";
    }
    check(failed, "Caster history did not obey the RAM limit");
    check(
      memory.status().ram.used === baseline,
      "Rejected frame retained incomplete caster history",
    );
    draw([one]);
    await shadow.collect();
    check(shadow.stats().writes === 1, "No root page after reducing geometry");
  } finally {
    renderer.destroy();
    target.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Leaked history reservation");
  }
}
export async function checkShadowCasterSwitch(device: GPUDevice) {
  const world = scene(device, { pageSize: 96, maxLevel: 0 });
  try {
    const dark = await world.paint();
    world.obstacle.castShadow = false;
    const lit = await world.paint();
    check(lit[center] > dark[center] + 75, "Opted-out objects still cast shadows");
    world.obstacle.instances[0].model = matrix(1.18, 0, 0.05);
    await world.paint();
    check(world.shadow.stats().writes === 0, "Moving a noncaster invalidated virtual pages");
    world.obstacle.instances[0].model = matrix(1.6, 0, 0.05);
    world.obstacle.castShadow = true;
    const again = await world.paint();
    check(lit[center] > again[center] + 75, "Re-enabled caster failed to update the page");
  } finally {
    await world.destroy();
  }
}

function saturate(world: ReturnType<typeof scene>) {
  // Three synchronous submissions keep both mappings pending when the third capture runs.
  const skipped = world.shadow.stats().skippedReadbacks;
  world.submit();
  world.submit();
  world.submit();
  check(
    world.shadow.stats().skippedReadbacks === skipped + 1,
    "The test did not saturate both readback slots",
  );
}

export async function checkShadowFeedbackPressure(device: GPUDevice) {
  const world = scene(device, { maxLevel: 3, pageSize: 32, capacity: 16, maxWrites: 2 });
  const { shadow, submit } = world;
  try {
    await shadow.collect();
    saturate(world);
    await shadow.collect();
    const count = shadow.stats().feedback;
    check(count > 1, "A skipped readback hid the last valid receiver requests");
    submit(false);
    await shadow.collect();
    check(shadow.stats().feedback === count, "Disabling shadows replaced valid feedback");
    for (let i = 0; i < 10; i++) {
      saturate(world);
      await shadow.collect();
      check(shadow.stats().feedback === count, "Back-pressure interrupted detail refinement");
    }
    const ready = shadow.stats();
    check(
      ready.resident > 1 && ready.writes === 0 && ready.feedbackErrors === 0,
      "Static shadow pool never converged",
    );
    submit(true, []);
    await shadow.collect();
    check(shadow.stats().feedback === count, "Skipped GPU requests were not retained");
    submit(true, []);
    await shadow.collect();
    check(shadow.stats().feedback === 0, "A real empty receiver set must clear demand");
  } finally {
    await world.destroy();
  }
}

export async function checkShadowFeedbackReset(device: GPUDevice) {
  const world = scene(device, { maxLevel: 3, pageSize: 32, capacity: 16 });
  const { shadow, submit } = world;
  const newLight = { sunDirection: [-2, 0, -1] } as const;
  try {
    saturate(world);
    submit(true, [], newLight);
    await shadow.collect();
    check(shadow.stats().feedback === 0, "Old projection completed after the light change");
    await device.queue.onSubmittedWorkDone();
    submit(true, [], newLight);
    await shadow.collect();
    check(shadow.stats().feedback === 0, "Uncopied requests survived the light change");
    submit();
    await shadow.collect();
    check(shadow.stats().feedback > 0, "New projection did not request pages");
    submit();
    shadow.invalidate();
    await shadow.collect();
    check(shadow.stats().feedback === 0, "Invalidated feedback reappeared after collection");
    saturate(world);
    shadow.invalidate();
    submit(true, []);
    await shadow.collect();
    await device.queue.onSubmittedWorkDone();
    submit(true, []);
    await shadow.collect();
    check(
      shadow.stats().feedback === 0 && shadow.stats().resident === 1,
      "Invalidation retained old receiver demand",
    );
    saturate(world);
    await shadow.collect();
    submit(true, [], {}, false, "discard");
    shadow.invalidate();
    submit(true, []);
    await shadow.collect();
    check(
      shadow.stats().feedback === 0,
      "A discarded copy retained requests from the old projection",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkShadowFeedbackDestroy(device: GPUDevice) {
  const world = scene(device, { maxLevel: 3, pageSize: 32, capacity: 16 });
  const { shadow } = world;
  try {
    saturate(world);
    const pending = shadow.collect();
    world.renderer.destroy();
    const next = new Renderer(device, "rgba8unorm", { shadow, memory: world.memory });
    try {
      await pending;
      await shadow.collect();
      const stats = shadow.stats();
      check(
        stats.feedback === 0 && stats.feedbackErrors === 0 && stats.resident === 0,
        "Detached mappings contaminated a new view",
      );
    } finally {
      next.destroy();
    }
  } finally {
    await world.destroy();
  }
}

export async function checkShadowAbortedFrame() {
  const surface = await openGPU(new OffscreenCanvas(67, 45), { gpuTiming: true });
  const { device, format } = surface;
  const memory = new Memory();
  const shadow = new VirtualShadows({ maxLevel: 1, capacity: 1, pageSize: 63 });
  const renderer = new Renderer(device, format, { memory, shadow, motion: true });
  const mesh = renderer.createMesh(quad);
  const ground: Batch = { mesh, instances: [{ model: matrix(0, 0, 0.85, 1.8, 1.8) }], revision: 0 };
  const draw = ({ encoder, view, width, height }: GPUFrame) =>
    renderer.render(encoder, view, {
      width,
      height,
      environment,
      batches: [ground],
      camera: { position: [0, 0, -1], viewProjection: matrix() },
    });
  const reason = Error("Later pass failed");
  try {
    for (let i = 0; i < 4; i++) {
      try {
        surface.frame((frame) => {
          draw(frame);
          throw reason;
        });
      } catch (error) {
        if (error !== reason) throw error;
      }
    }
    const recovered = await surface.capture(draw);
    const writes = shadow.stats().writes;
    const reset = renderer.temporalInputs().reset;
    shadow.invalidate();
    const reference = await surface.capture(draw);
    check(
      recovered.data.every((v, i) => v === reference.data[i]),
      "Unsubmitted shadow depth was treated as resident",
    );
    check(writes === 1 && reset, "Aborted root or motion history survived");
    await surface.capture(draw);
    await shadow.collect();
    const stats = shadow.stats();
    check(
      stats.writes === 0 && stats.feedbackErrors === 0 && stats.skippedReadbacks === 0,
      "Recovery disabled shadow reuse",
    );
    check(!renderer.temporalInputs().reset, "Motion did not resume after recovery");
  } finally {
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    surface.destroy();
    check(memory.status().count === 0, "Aborted shadow frame retained allocations");
  }
}

export async function checkMaskedShadowInvalidation(device: GPUDevice) {
  const world = scene(device, { pageSize: 64, maxLevel: 1, capacity: 1 });
  const texture = device.createTexture({
    format: "rgba8unorm",
    size: [1, 1],
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  function write(alpha: number) {
    device.queue.writeTexture({ texture }, new Uint8Array([255, 255, 255, alpha]), {}, [1, 1]);
  }
  try {
    const { obstacle, renderer } = world;
    obstacle.revision = 1;
    obstacle.pbr = renderer.createMaterial({ alphaCutoff: 0.5 });
    const shade = (await world.paint())[center];
    obstacle.albedoMap = texture.createView();
    write(0);
    const lit = (await world.paint())[center];
    check(lit > shade + 75, "Switching albedo kept the old opaque shadow");
    await world.paint();
    check(world.shadow.stats().writes === 0, "Unchanged masked caster invalidated the page");
    write(255);
    obstacle.pbr.invalidateMask();
    check((await world.paint())[center] === shade, "Updated mask failed to invalidate the page");
    obstacle.pbr = renderer.createMaterial({ alphaCutoff: 0.5, opacity: 0.4 });
    check((await world.paint())[center] === lit, "Material replacement retained old mask");
    delete obstacle.pbr;
    check((await world.paint())[center] === shade, "Removing the mask left a stale shadow");
  } finally {
    texture.destroy();
    await world.destroy();
  }
}

export async function checkSkinShadowBounds(device: GPUDevice) {
  const world = scene(device, { pageSize: 64, maxLevel: 2, capacity: 1 });
  const { obstacle, renderer, shadow, memory } = world;
  const mesh = renderer.createDynamicMesh(quad);
  obstacle.mesh = mesh;
  obstacle.revision = 0;
  try {
    const original = await world.paint();
    await world.paint();
    check(shadow.stats().writes === 0, "Stationary dynamic mesh rewrote a shadow");
    const before = memory.status().count;
    const moved = quad.vertices.slice();
    for (let i = 0; i < moved.length; i += 12) moved[i] -= 2.2;
    mesh.write(moved);
    const lit = await world.paint();
    check(lit[center] > original[center] + 75, "Deformed caster left stale shadow depth");
    check(shadow.stats().writes === 1, "Deformed caster did not invalidate shadow cache");
    check((await renderer.readStats()).visible === 2, "Deformed caster was culled by stale bounds");
    mesh.write(quad.vertices);
    const reset = await world.paint();
    check(reset[center] === original[center], "Restored shadow mismatch");
    check((await renderer.readStats()).visible === 1, "Offscreen caster remained visible");
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === before, "Geometry update retained extra resources");
    let failures = 0;
    for (const data of [moved.slice(12), moved.fill(NaN)])
      try {
        mesh.write(data);
      } catch {
        failures++;
      }
    mesh.destroy();
    try {
      mesh.write(quad.vertices);
    } catch {
      failures++;
    }
    check(failures === 3, "Invalid dynamic mesh update accepted");
  } finally {
    await world.destroy();
  }
}

export async function checkWorldShadowDemand(device: GPUDevice) {
  for (const feedback of ["depth", "fragment"] as const) {
    const world = scene(device, { pageSize: 32, maxLevel: 8, capacity: 64, feedback }, 0.84);
    const env = { sunDirection: [0, 0, -1] } as const;
    try {
      await world.paint(true, [world.ground], env);
      const { feedback } = world.shadow.stats();
      check(feedback > 64 && feedback < 512, "Distant receivers flooded fine-page feedback");
      for (let i = 0; i < 10; i++) await world.paint(true, [world.ground], env);
      const ready = world.shadow.stats();
      check(ready.maxResidentLevel === 8, "High-resolution near pages lost to distant demand");
      check(ready.writes === 0 && ready.resident === 64, "Large shadow working set did not settle");
    } finally {
      await world.destroy();
    }
  }
}

export async function checkRollingShadowGrid(device: GPUDevice) {
  const world = scene(device, {
    pageSize: 32,
    maxLevel: 4,
    capacity: 96,
    maxWrites: 96,
    snapLevel: 4,
  });
  const { shadow } = world;
  const move = (y: number) => world.paint(true, undefined, { shadowCenter: [0.01, y, 0.4] });
  try {
    await world.paint();
    const original = await world.paint();
    const drift = await move(0.01);
    check(
      shadow.stats().writes === 0 && original.every((p, i) => p === drift[i]),
      "Subcell camera drift invalidated stationary receiver samples",
    );
    const shifted = await move(0.26);
    const result = shadow.stats();
    check(
      result.writes === 1 && result.invalidated === 1 && result.remapped > 1,
      "A one-cell move dropped overlapping fine shadow pages",
    );
    check(
      original.every((p, i) => p === shifted[i]),
      "Scrolled depth moved in world space",
    );
    shadow.invalidate();
    await move(0.26);
    const rebuilt = await move(0.26);
    check(
      shifted.every((p, i) => p === rebuilt[i]),
      "Reused pages diverged from fresh depth",
    );
    await world.paint(true, undefined, { shadowCenter: [1.5, 0.26, 0.4] });
    check(shadow.stats().resident === 1, "Light-space depth changed without invalidating pages");
  } finally {
    await world.destroy();
  }
}

export async function checkShadowOnlyProxy(device: GPUDevice) {
  const world = scene(device, { pageSize: 96, maxLevel: 0 });
  const { ground, obstacle, renderer, shadow } = world;
  ground.castShadow = false;
  obstacle.shadowOnly = true;
  obstacle.occluder = true;
  obstacle.revision = 0;
  obstacle.instances = [{ model: matrix(0.6, 0, 0.55, 0.43, 0.5) }];
  try {
    const lit = await world.paint(false);
    const off = await renderer.readStats();
    check(off.instances === 1 && off.visible === 1, "Disabled shadows still prepared proxy draws");
    const dark = await world.paint();
    const stats = await renderer.readStats();
    check(dark[center] + 75 < lit[center], "A shadow-only caster failed to shade visible terrain");
    check(
      stats.visible === 1 && stats.visibleByBatch[1] === 0,
      "A proxy entered camera visibility",
    );
    obstacle.shadowOnly = false;
    await world.paint();
    check((await renderer.readStats()).visible === 2, "A former proxy remained camera-invisible");
    check(
      shadow.stats().writes === 0,
      "Changing camera visibility invalidated identical shadow depth",
    );
    obstacle.shadowOnly = true;
    obstacle.castShadow = false;
    const cleared = await world.paint();
    check(cleared[center] === lit[center], "A disabled proxy retained stale depth");
  } finally {
    await world.destroy();
  }
}

export async function checkShadowPartitionOrder(device: GPUDevice) {
  const world = scene(device, { pageSize: 32, maxLevel: 4, capacity: 64, maxWrites: 64 });
  const { ground, obstacle, shadow } = world;
  obstacle.revision = 0;
  const distant: Batch = { mesh: ground.mesh, instances: [{ model: matrix(30, 0, 0.5) }] };
  try {
    await world.paint();
    const original = await world.paint();
    const reordered = await world.paint(true, [distant, obstacle, ground]);
    check(
      original.every((p, i) => p === reordered[i]),
      "Reordering chunks changed stationary depth",
    );
    check(shadow.stats().writes === 0, "Loading an off-grid chunk dirtied resident pages");
    await world.paint(true, [ground, obstacle]);
    check(
      shadow.stats().invalidated === 0,
      "Unloading an off-grid chunk invalidated static partitions",
    );
    obstacle.instances[0].model[13] = 0.7;
    obstacle.revision++;
    const moved = await world.paint(true, [obstacle, ground]);
    check(moved[center] > original[center] + 75, "A moved partition left a stale shadow");
    check(
      shadow.stats().invalidated < shadow.stats().resident,
      "A moving partition flushed the pool",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkShadowReceiverSlope(device: GPUDevice) {
  await slope(device, "");
  await slope(device, "s.normal=normalize(vec3f(2.,0.,-1.));");
}

async function slope(device: GPUDevice, surfaceWGSL: string) {
  const world = scene(device, { pageSize: 32, maxLevel: 5, capacity: 1 }, -1, surfaceWGSL);
  if (surfaceWGSL) world.ground.surface = "custom";
  try {
    const lit = await world.paint(false, [world.ground]);
    const shadowed = await world.paint(true, [world.ground], { shadowBias: 0.000001 });
    for (let y = 20; y < 44; y++) {
      for (let x = 20; x < 44; x++) {
        const i = y * 256 + x * 4;
        check(Math.abs(lit[i] - shadowed[i]) <= 1, "Slope acne on a coarse receiver page");
      }
    }
  } finally {
    await world.destroy();
  }
}

export async function checkWorldShadowBias(device: GPUDevice) {
  const shadow = new VirtualShadows({ pageSize: 128, maxLevel: 8, capacity: 4 });
  const renderer = new Renderer(device, "rgba8unorm", { sampleDepth: true, shadow });
  const target = device.createTexture({
    size: [8, 8],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const bias = (environment: Partial<Environment>) => {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      width: 8,
      height: 8,
      msaa: false,
      camera: { position: [0, 0, -1], viewProjection: matrix() },
      environment: { shadowRadius: 16384, ...environment },
      batches: [],
    });
    device.queue.submit([encoder.finish()]);
    return renderer.screenInputs().shadowBias;
  };
  try {
    const world = bias({}) * 65536;
    check(world > 0 && world < 1, "Default virtual bias hides meter-scale objects");
    check(bias({ shadowBias: 0 }) === 0, "Explicit zero bias was replaced");
  } finally {
    target.destroy();
    renderer.destroy();
  }
}

export async function checkWorldShadowPartitions(device: GPUDevice) {
  const world = scene(device, { pageSize: 32, maxLevel: 4, capacity: 96, maxWrites: 96 });
  const { ground, obstacle, shadow } = world;
  const distant: Batch = {
    mesh: ground.mesh,
    instances: [{ model: matrix(1.6, 1.55, 0.05, 0.3, 0.4) }],
    revision: 0,
    shadowOnly: true,
  };
  ground.castShadow = false;
  obstacle.revision = 0;
  const batches = [ground, obstacle, distant];
  try {
    await world.paint(true, batches);
    const original = await world.paint(true, batches);
    const stats = shadow.stats();
    check(stats.culled >= stats.writes && stats.draws > 0, "Fine pages drew unrelated partitions");
    check(stats.draws + stats.culled === 2 * stats.writes, "Proxy batch accounting drifted");
    obstacle.instances[0].model[13] = -1.5;
    obstacle.revision++;
    distant.instances[0].model[13] = 0;
    distant.revision = 1;
    const updated = await world.paint(true, batches);
    check(updated[center] === original[center], "Cached bounds culled a moved partition");
    distant.instances[0].model[13] = 1.5;
    distant.revision = 2;
    check(
      (await world.paint(true, batches))[center] > updated[center] + 75,
      "Old partition depth persisted",
    );
    await world.paint(true, batches);
    check(
      shadow.stats().draws === 0 && shadow.stats().culled === 0,
      "Stable pages still traversed partitions",
    );
  } finally {
    await world.destroy();
  }
}

export async function checkWorldShadowDiagnostics(device: GPUDevice) {
  const world = scene(device, { pageSize: 32, maxLevel: 4, capacity: 96, maxWrites: 96 });
  const catalog = new Catalog();
  const remove = catalog.install(shadowOperations(world.shadow, "sun"));
  const read = catalog.connect(["read"]),
    write = catalog.connect(["write"]);
  const position = [0, 0, 0.85] as const;
  try {
    check(
      !(await read.invoke("sun.probe", { position })).ok,
      "An empty pool reported a valid cell",
    );
    await world.paint();
    const root = world.shadow.probe(position);
    check(root.inside && root.level === 0 && root.texelSize > 0.12, "Incorrect fallback probe");
    await world.paint();
    const mapped = world.shadow.probe(position);
    const stats = world.shadow.stats();
    check(mapped.inside && mapped.level === 4 && mapped.texelSize < 0.008, "Incorrect fine probe");
    check(!world.shadow.probe([0, 0, 8]).inside, "Out-of-volume probe returned a page");
    check(
      stats.levels.reduce((a, b) => a + b, 0) === stats.resident,
      "Inconsistent page histogram",
    );
    check(stats.vram > 96 * 36 * 36 * 4 && stats.ram > 32 * 4, "Incomplete shadow byte accounting");
    check(
      (await read.invoke("sun.stats")).ok && (await read.invoke("sun.probe", { position })).ok,
      "Virtual shadow diagnostics were not discoverable",
    );
    check(!(await read.invoke("sun.invalidate")).ok, "Read-only agent invalidated pages");
    check(
      !(await write.invoke("sun.budget", { maxWrites: 0 })).ok,
      "Invalid write budget accepted",
    );
    check((await write.invoke("sun.budget", { maxWrites: 2 })).ok, "Write budget update failed");
    check((await write.invoke("sun.invalidate")).ok, "Explicit invalidation failed");
    await world.paint();
    await world.paint();
    check(world.shadow.stats().writes === 2, "Updated budget was ignored");
  } finally {
    remove();
    await world.destroy();
  }
}

export async function checkGrazingShadowContact(device: GPUDevice) {
  const world = scene(device, { pageSize: 64, maxLevel: 0, capacity: 1 });
  const { ground, obstacle } = world;
  obstacle.shadowOnly = true;
  // At a 4:1 sun angle a blocker 5 cm above the plane casts 20 cm sideways.
  // Move that contact patch through sub-texel phases of the fixed light grid.
  const settings = { sunDirection: [4, 0, -1] as const, shadowBias: 0.000001 };
  try {
    for (const sunDirection of [
      [4, 0, -1],
      [11, -3, -1],
      [18, -4, -1],
      [7, 4, -1],
    ] as const) {
      const angle = { ...settings, sunDirection };
      const lit = await world.paint(false, [ground], angle);
      const bare = await world.paint(true, [ground], angle);
      for (let x = 18; x < 46; x++) {
        const p = 32 * 256 + x * 4;
        check(Math.abs(lit[p] - bare[p]) <= 1, "Low sun caused receiver acne");
      }
    }
    const lit = await world.paint(false, [ground], settings);
    for (let i = -5; i <= 5; i++) {
      obstacle.instances[0].model.set(matrix(0.2 + i / 32, 0, 0.8, 0.72, 1));
      const shaded = await world.paint(true, [ground, obstacle], settings);
      const p = center + i * 4;
      check(lit[p] - shaded[p] > 58, "Grazing-angle bias erased contact shadow");
    }
  } finally {
    await world.destroy();
  }
}

export async function checkVirtualShadowSamplerBudget(device: GPUDevice) {
  const pass = new VirtualShadows({ pageSize: 32, maxLevel: 0 }).create(device);
  try {
    const material = device.createBindGroupLayout({
      entries: Array.from({ length: device.limits.maxSamplersPerShaderStage }, (_, binding) => ({
        binding,
        visibility: GPUShaderStage.FRAGMENT,
        sampler: {},
      })),
    });
    device.createPipelineLayout({ bindGroupLayouts: [pass.layout, material] });
  } finally {
    pass.destroy?.();
  }
}

export async function checkShadowDepthStorage(device: GPUDevice) {
  const shadow = new VirtualShadows({ pageSize: 32, maxLevel: 4, feedback: "depth" });
  const pass = shadow.create(device);
  try {
    check(
      !shadow.wgsl.includes("pageRequests"),
      "Unused fragment storage retained for depth demand",
    );
    const material = device.createBindGroupLayout({
      entries: Array.from(
        { length: device.limits.maxStorageBuffersPerShaderStage - 1 },
        (_, binding) => ({
          binding,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: "read-only-storage" },
        }),
      ),
    });
    device.createPipelineLayout({ bindGroupLayouts: [pass.layout, material] });
  } finally {
    pass.destroy?.();
  }
}
