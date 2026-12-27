import { type Batch, type Frame, type Mesh, Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { projection } from "./projection.ts";

function check(value: boolean, message: string) {
  if (!value) throw Error(message);
}

function transform(size = 1, x = 0, y = 0, z = 0) {
  return new Float32Array([size, 0, 0, 0, 0, size, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}
const square = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [x, y, 0, 0, 0, -1, 0, 0, 1, 1, 1, 1]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
const dark = {
  sunColor: [0, 0, 0],
  ambient: [0, 0, 0],
  skyTop: [0, 0, 0],
  skyHorizon: [0, 0, 0],
  fogDensity: 0,
} as const;

function wall(mesh: Mesh, size = 0.75, x = 0, z = 0.25): Batch {
  return {
    mesh,
    occluder: true,
    instances: [{ model: transform(size, x, 0, z), tint: [1, 0, 0], emissive: 1 }],
  };
}
function batch(mesh: Mesh, x = 0, size = 0.085, z = 0.75): Batch {
  return { mesh, instances: [{ model: transform(size, x, 0, z), tint: [0, 1, 0], emissive: 1 }] };
}

function scene(device: GPUDevice, motion = false, memory = new Memory(), sampleDepth = false) {
  const format = "rgba8unorm";
  const renderer = new Renderer(device, format, {
    occlusion: true,
    sampleDepth,
    motion,
    memory,
    shadowSize: 256,
  });
  const mesh = renderer.createMesh(square);
  async function paint(batches: Batch[], settings: Partial<Frame> = {}) {
    const frame: Frame = {
      width: 64,
      height: 64,
      camera: { viewProjection: projection(), position: [0, 0, -1] },
      shadows: false,
      msaa: false,
      batches,
      environment: dark,
      ...settings,
    };
    const { width, height } = frame;
    const target = device.createTexture({
      format,
      size: [width, height],
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    const bytesPerRow = 256 * Math.ceil(width / 64);
    const buffer = device.createBuffer({
      size: bytesPerRow * height,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    try {
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), frame);
      encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow }, [width, height]);
      device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const pixels = new Uint8Array(buffer.getMappedRange().slice(0));
      const stats = await renderer.readStats();
      return { pixels, stats };
    } finally {
      buffer.destroy();
      target.destroy();
    }
  }
  async function compare(batches: Batch[], options: Partial<Frame> = {}) {
    const baseline = await paint(batches, { ...options, occlusion: false });
    const current = await paint(batches, options);
    check(
      current.pixels.every((value, i) => value === baseline.pixels[i]),
      "Occlusion dropped visible pixels",
    );
    check(
      baseline.stats.occluded === 0 && baseline.stats.occlusionLevels === 0,
      "Disabled occlusion still ran",
    );
    check(
      current.stats.visible + current.stats.occluded === baseline.stats.visible,
      "Frustum and occlusion counts disagree",
    );
    return current;
  }
  async function destroy() {
    renderer.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Occlusion resources leaked");
  }
  return { renderer, mesh, paint, compare, destroy };
}

export async function checkRelativeOcclusion(device: GPUDevice) {
  const { mesh, compare, destroy } = scene(device);
  try {
    for (const x of [0, 10_000_000]) {
      const viewProjection = new Float32Array([
        1,
        0,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        0,
        -1,
        -x,
        0,
        0.125,
        0,
      ]);
      const camera = { position: [x, 0, 0] as const, viewProjection, eyeDepth: 0.125 };
      const cover = wall(mesh, 0.08, x, -0.5);
      const subject = batch(mesh, x, 0.47, -1);
      subject.instances[0].model[5] = 0.03;
      const { stats } = await compare([cover, subject], { camera });
      check(stats.visible === 2, "An offset collapsed the wider subject behind a narrow occluder");
    }
  } finally {
    await destroy();
  }
}

export async function checkOcclusion(device: GPUDevice) {
  const { mesh, compare, destroy } = scene(device);
  const candidates = batch(mesh);
  candidates.instances = [
    ...candidates.instances,
    ...batch(mesh, 0.85).instances,
    ...batch(mesh, 2).instances,
  ];
  const batches = [{ mesh, instances: [] }, wall(mesh), candidates];
  try {
    for (const msaa of [false, true]) {
      const { stats } = await compare(batches, { msaa });
      check(
        stats.visibleByBatch.join(",") === "0,1,1",
        "Occluded instance reached the indirect draw",
      );
      check(stats.occludedByBatch.join(",") === "0,0,1", "Occlusion mixed with frustum culling");
      check(stats.occlusionLevels === 6, "Expected six reduction levels for a 64 pixel target");
    }
    const odd = await compare(batches, { width: 63, height: 45 });
    check(
      odd.stats.occluded === 1 && odd.stats.occlusionLevels === 6,
      "Odd screen extent lost a blocker",
    );
  } finally {
    await destroy();
  }
}

function perspective(direction: 1 | -1) {
  const d = direction;
  return {
    position: [0, 0, 0],
    viewProjection: new Float32Array([d, 0, 0, 0, 0, 1, 0, 0, 0, 0, d / 15, -d, 0, 0, 4 / 15, 0]),
  } as const;
}

export async function checkOcclusionChanges(device: GPUDevice) {
  const { mesh, paint, compare, destroy } = scene(device, true);
  const door = wall(mesh, 0.58, 0, -1);
  door.revision = 0;
  const goal = batch(mesh, 0, 0.15, -2);
  const behind = batch(mesh, 0, 0.15, 2);
  const batches = [door, goal, behind];
  const settings = { camera: perspective(1), jitter: [0.375, -0.25] } as const;
  const green = 32 * 260 + 1;
  try {
    const initial = await compare(batches, settings);
    check(
      initial.stats.occluded === 1 && initial.pixels[green] === 0,
      "Perspective culling ignored the wall",
    );
    const turned = await paint(batches, { camera: perspective(-1), resetHistory: true });
    check(
      turned.stats.occluded === 0 && turned.pixels[green] > 190,
      "Camera turn reused stale depth",
    );
    await paint(batches, settings);
    door.instances[0].model[12] = 1.2;
    door.revision++;
    const moved = await paint(batches, settings);
    check(
      moved.stats.occluded === 0 && moved.pixels[green] > 190,
      "Moving blocker hid the revealed object",
    );
    door.instances[0].model[12] = 0;
    door.revision++;
    const closed = await paint(batches, settings);
    check(closed.stats.occluded === 1, "Restoring the wall did not occlude");
    const removed = await paint([goal, behind], settings);
    check(
      removed.stats.occlusionLevels === 0 && removed.pixels[green] > 190,
      "Removed wall left stale depth",
    );
    const crossing = batch(mesh, 0, 0.05, -0.2);
    crossing.instances[0].model[2] = 0.45;
    const clipped = await compare([door, crossing], settings);
    check(clipped.stats.visible === 2, "Near-plane crossing must remain visible");
  } finally {
    await destroy();
  }
}

export async function checkOcclusionEdges(device: GPUDevice) {
  const { mesh, compare, destroy } = scene(device);
  const goal = batch(mesh);
  try {
    const left = wall(mesh, 32.6 / 64, 32.6 / 64 - 1);
    const right = wall(mesh, 31 / 64, 33 / 64);
    const slit = await compare([left, right, goal], { msaa: true });
    check(
      slit.stats.occluded === 0 && slit.pixels[32 * 260 + 1] > 0,
      "MSAA lost a subpixel opening",
    );
    const odd = await compare(
      [wall(mesh, 64.2 / 67, 64.2 / 67 - 1), batch(mesh, 124 / 67 - 1, 5.6 / 67)],
      { width: 67, height: 65 },
    );
    check(
      odd.stats.occluded === 0 && odd.pixels[32 * 512 + 64 * 4 + 1] > 100,
      "An odd tail texel was dropped",
    );
    const tie = await compare([wall(mesh), batch(mesh, 0, 0.085, 0.25001)]);
    check(tie.stats.occluded === 0, "Uncertain depth ties should survive");
    const custom = wall(mesh);
    custom.surface = "custom";
    const skipped = await compare([custom, goal]);
    check(skipped.stats.occlusionLevels === 0, "Custom material was assumed opaque");
    const clipped = await compare([wall(mesh), goal], { clipPlane: [0, 0, 1, -0.5] });
    check(
      clipped.stats.occlusionLevels === 0 && clipped.pixels[32 * 260 + 1] > 190,
      "Clipped blocker hid visible geometry",
    );
    const tiny = await compare([wall(mesh), goal], { width: 1, height: 1 });
    check(
      tiny.stats.occlusionLevels === 1 && tiny.stats.occluded === 0,
      "Invalid one-pixel hierarchy",
    );
  } finally {
    await destroy();
  }
}

export async function checkOcclusionCasters(device: GPUDevice) {
  const { mesh, paint, compare, destroy } = scene(device);
  const blocker = wall(mesh, 0.55, 0, 0.2);
  blocker.castShadow = false;
  const caster = batch(mesh, 0, 0.12, 0.4);
  const receiver: Batch = {
    mesh,
    castShadow: false,
    instances: [{ model: transform(0.18, -0.6875, 0, 0.8) }],
  };
  const batches = [blocker, caster, receiver];
  const settings = {
    shadows: true,
    environment: {
      ...dark,
      sunDirection: [1.7, 0, -1],
      sunColor: [3, 3, 3],
      shadowCenter: [0, 0, 0.45],
      shadowRadius: 1.5,
    },
  } as const;
  try {
    const hidden = await compare(batches, settings);
    check(hidden.stats.occludedByBatch.join(",") === "0,1,0", "Caster remained camera visible");
    caster.castShadow = false;
    const disabled = await paint(batches, settings);
    const i = 32 * 256 + 10 * 4;
    check(
      disabled.pixels[i] > hidden.pixels[i] + 60,
      "Camera occlusion removed the projected shadow",
    );
  } finally {
    await destroy();
  }
}

export async function checkLayeredOcclusion(device: GPUDevice) {
  const { renderer, mesh, destroy } = scene(device, false, new Memory(), true);
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const frame: Frame = {
    width: 64,
    height: 64,
    msaa: false,
    camera: { viewProjection: projection(), position: [0, 0, -1] },
    batches: [wall(mesh), batch(mesh), { ...batch(mesh, 0, 0.1, 0.1), transparent: "foreground" }],
  };
  const view = target.createView();
  try {
    const first = device.createCommandEncoder();
    const expired = renderer.renderLayers(first, view, frame);
    if (!expired) throw Error("Missing foreground on the shadowed frame");
    device.queue.submit([first.finish()]);
    check((await renderer.readStats()).occluded === 1, "Layered rendering lost occlusion");
    check(!!renderer.screenInputs().shadow, "Layered rendering lost shadow sampling");

    const second = device.createCommandEncoder();
    let overlays = 0;
    const draw = renderer.renderLayers(second, view, {
      ...frame,
      shadows: false,
      occlusion: false,
      overlay: () => overlays++,
    });
    if (!draw) throw Error("Missing foreground after disabling shadows and occlusion");
    let rejected = false;
    try {
      expired();
    } catch (error) {
      rejected = error instanceof Error && error.message === "Expired foreground layer";
    }
    check(rejected && !overlays, "An earlier foreground was still in use");
    draw();
    device.queue.submit([second.finish()]);
    const stats = await renderer.readStats();
    check(overlays === 1 && stats.visible === 3 && !stats.occlusionLevels, "Stale layered frame");
    check(!renderer.screenInputs().shadow, "Previous frame's shadow binding is still active");
  } finally {
    target.destroy();
    await destroy();
  }
}

export async function checkOcclusionWorkload(device: GPUDevice) {
  const { mesh, paint, destroy } = scene(device);
  const instances = Array.from({ length: 4097 }, () => ({ model: transform(0.06, 0, 0, 0.8) }));
  instances.push({ model: transform(0.05, 0.9, 0, 0.6) }, { model: transform(0.05, 4, 0, 0.6) });
  const blocker = wall(mesh);
  const candidates: Batch = { mesh, instances, revision: 0 };
  try {
    const initial = await paint([blocker, candidates]);
    check(
      initial.stats.visible === 2 && initial.stats.occluded === 4097,
      "Lost an occlusion workgroup",
    );
    blocker.occluder = false;
    candidates.occluder = true;
    const switched = await paint([blocker, candidates]);
    check(
      switched.stats.visible === 4099 && switched.stats.occluded === 0,
      "Batch role reused old counters",
    );
    const empty = await paint([]);
    check(
      empty.stats.visible === 0 && empty.stats.occlusionLevels === 0,
      "Empty frame used a depth pyramid",
    );
  } finally {
    await destroy();
  }
}

export async function checkOcclusionBudget(device: GPUDevice) {
  const limit = 512 * 1024;
  const memory = new Memory({ vram: limit });
  const { mesh, paint, destroy } = scene(device, false, memory);
  const batches = [wall(mesh), batch(mesh)];
  try {
    await paint(batches, { occlusion: false });
    await device.queue.onSubmittedWorkDone();
    const baseline = memory.status().vram.used;
    const pyramidBytes = 5468;
    const pressure = memory.reserve("Reserved texture", {
      vram: limit - baseline - pyramidBytes + 1,
    });
    try {
      let denied = false;
      try {
        await paint(batches);
      } catch (error) {
        if (!(error instanceof BudgetError)) throw error;
        denied = true;
      }
      check(denied, "An undersized budget allocated a depth pyramid");
      const fallback = await paint(batches, { occlusion: false });
      check(fallback.stats.visible === 2, "Budget fallback lost a batch");
    } finally {
      pressure.release();
    }
    const active = await paint(batches);
    await device.queue.onSubmittedWorkDone();
    check(active.stats.occluded === 1, "Recovery after occlusion budget failure lost visibility");
    check(
      memory.status().vram.used === baseline + pyramidBytes,
      "Mip or dimension allocation is missing",
    );
    await paint(batches, { occlusion: false });
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === baseline, "Disabling occlusion retained the hierarchy");
    await paint(batches);
    await device.queue.onSubmittedWorkDone();
    const old = memory.status().vram.used;
    const enlarged = 72 * 72 * 4;
    const resize = memory.reserve("Scene resize", { vram: limit - old - enlarged });
    try {
      try {
        await paint(batches, { width: 72, height: 72 });
        throw Error("Unexpected resize success");
      } catch (error) {
        if (!(error instanceof BudgetError)) throw error;
      }
      await device.queue.onSubmittedWorkDone();
      const external = limit - old - enlarged;
      check(
        memory.status().vram.used - external === baseline - 64 * 64 * 4 + enlarged,
        "Obsolete pyramid pinned on resize failure",
      );
    } finally {
      resize.release();
    }
    const resized = await paint(batches, { width: 72, height: 72 });
    check(resized.stats.occluded === 1, "Retry did not rebuild the hierarchy");
  } finally {
    await destroy();
  }
}

export async function checkReverseZLayers(device: GPUDevice) {
  for (const motion of [false, true]) {
    const { mesh, renderer, compare, destroy } = scene(device, motion, new Memory(), true);
    try {
      const camera: Frame["camera"] = {
        position: [0, 0, 2],
        viewProjection: transform(),
      };
      for (const msaa of motion ? [false] : [false, true]) {
        const options = { camera, msaa, width: 63, height: 57 };
        const { pixels, stats } = await compare(
          [wall(mesh, 0.79, 0, 0.65), batch(mesh, 0, 0.16, 0.24), batch(mesh, 0, 0.06, 0.91)],
          options,
        );
        check(
          stats.visible === 2 && stats.occluded === 1 && stats.occludedByBatch[1] === 1,
          "Reversed hierarchy kept a hidden candidate or removed the foreground",
        );
        const green = (y: number, x: number) => pixels[y * 256 + x * 4 + 1];
        check(
          green(28, 31) > 90 && green(28, 21) < 5 && green(3, 3) < 5,
          "Reverse depth did not draw sky, foreground and wall in order",
        );
        const inputs = renderer.screenInputs();
        check(
          inputs.depth.format === "depth32float",
          "Depth storage or camera did not keep reverse depth",
        );
      }
      const near = 0.076,
        far = 3950,
        scale = near / (far - near);
      const vp = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, scale, -1, 0, 0, scale * far, 0]);
      for (let i = 0; i < 12; i++) {
        const range = 865 + i * 0.001;
        const layers = [wall(mesh, 450, 0, -range - 0.003), batch(mesh, 0, 350, -range)];
        const { pixels } = await compare(i % 2 ? layers : layers.reverse(), {
          msaa: false,
          camera: { ...camera, position: [0, 0, 0], viewProjection: vp },
        });
        check(pixels[(32 * 64 + 32) * 4 + 1] > 90, "Millimetre layers changed order at range");
      }
    } finally {
      await destroy();
    }
  }
}
