import { type PostOptions, PostProcessor } from "@crystal/post";
import { Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const center = 32 * 260;
function check(condition: boolean, why: string) {
  if (!condition) throw Error(why);
}

function overlay(device: GPUDevice, format: GPUTextureFormat) {
  const module = device.createShaderModule({
    code: `
    @vertex fn vertex(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
      return vec4f(vec2f(f32((i<<1u)&2u),f32(i&2u))*2.0-1.0,0,1);
    }
    @fragment fn fragment()->@location(0) vec4f{return vec4f(0,1,1,1);}
  `,
  });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module },
    fragment: { module, targets: [{ format }] },
  });
  return (encoder: GPUCommandEncoder, view: GPUTextureView) => {
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: "load", storeOp: "store" }],
    });
    pass.setPipeline(pipeline);
    pass.setScissorRect(30, 30, 4, 4);
    pass.draw(3);
    pass.end();
  };
}

function setup(device: GPUDevice, format: GPUTextureFormat, hdr = false, motion = false) {
  const post = new PostProcessor(device, format, { hdr });
  const renderer = new Renderer(device, post.sceneFormat, { shadowSize: 32, motion });
  const mesh = renderer.createMesh({
    vertices: new Float32Array(
      [
        [-0.65, -0.5],
        [0.67, -0.5],
        [0.05, 0.59],
      ].flatMap(([x, y]) => [x, y, 0.5, 0, 0, -1, 0, 0, 1, 1, 1, 1]),
    ),
    indices: new Uint32Array([0, 1, 2]),
  });
  const target = device.createTexture({
    size: [64, 64],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const readback = device.createBuffer({
    size: 64 * 64 * 4,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const drawUI = overlay(device, format);
  async function paint(
    settings: PostOptions | false,
    size = 64,
    ui = false,
    emissive = 2,
    msaa = false,
  ) {
    const encoder = device.createCommandEncoder();
    const view = target.createView();
    const source = settings === false ? view : post.source(size, size);
    renderer.render(encoder, source, {
      width: size,
      height: size,
      shadows: false,
      msaa,
      camera: { position: [0, 0, -1], viewProjection: identity },
      batches: [{ mesh, instances: [{ model: identity, tint: [1, 0.2, 0.04], emissive }] }],
      environment: {
        sunColor: [0, 0, 0],
        ambient: [0, 0, 0],
        skyTop: [0, 0, 0],
        skyHorizon: [0, 0, 0],
        fogDensity: 0,
      },
    });
    if (settings !== false) post.render(encoder, view, settings);
    if (ui) drawUI(encoder, view);
    encoder.copyTextureToBuffer(
      { texture: target },
      { buffer: readback, bytesPerRow: 256 },
      [64, 64],
    );
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    const pixels = new Uint8Array(readback.getMappedRange().slice(0));
    readback.unmap();
    return pixels;
  }
  return {
    paint,
    post,
    renderer,
    destroy() {
      readback.destroy();
      target.destroy();
      post.destroy();
      renderer.destroy();
    },
  };
}

export async function checkPost(device: GPUDevice) {
  const scene = setup(device, "rgba8unorm");
  try {
    const initial = await scene.paint(false);
    const neutral = await scene.paint({});
    check(
      neutral.every((c, i) => Math.abs(c - initial[i]) <= 2),
      "Neutral processing changed scene color",
    );
    const muted = await scene.paint({ saturation: 0 });
    check(
      Math.abs(muted[center] - muted[center + 2]) < 2 && muted[center] > 100,
      "Saturation did not remove color",
    );
    const dark = await scene.paint({ exposure: 0.5 });
    check(dark[center] < neutral[center] - 20, "Exposure did not modulate the scene");
    const smooth = await scene.paint({ antialias: true });
    check(
      smooth.some((c, i) => i % 4 === 0 && c > 10 && c < 225 && initial[i] < 3),
      "AA did not mix edge coverage",
    );
    check(Math.abs(smooth[center] - neutral[center]) <= 2, "AA degraded the flat interior");
    const sharp = await scene.paint({ antialias: true, sharpness: 0.8 });
    check(
      sharp.some((c, i) => Math.abs(c - smooth[i]) > 4),
      "Missing edge sharpening",
    );
    const bilinear = await scene.paint({}, 31);
    const cubic = await scene.paint({ upscale: true }, 31);
    check(
      cubic.some((c, i) => Math.abs(c - bilinear[i]) > 3),
      "Upscaling did not reconstruct detail",
    );
    check(cubic[center] > 220 && cubic[0] === 0, "Upscaling changed a uniform region");
    const glow = await scene.paint({ bloom: 0.7, threshold: 0.45 });
    const near = (51 * 64 + 32) * 4;
    const far = 63 * 64 * 4;
    check(
      glow[near] > neutral[near] + 15 && glow[near] > glow[far],
      "Bloom did not spread past the light source",
    );
    check(scene.post.inspect().passes.length === 5, "Missing glow passes");
    const transient = scene.post.inspect().transients;
    check(
      transient.physical === 4 && transient.vram === 8 * (32 ** 2 + 16 ** 2 + 8 ** 2 + 4 ** 2),
      "Unexpected bloom texture allocation",
    );
    check(
      transient.slots[0].last === 1 && transient.slots[1].last === 4,
      "Wrong intermediate lifetimes",
    );
    const off = await scene.paint({});
    check(
      scene.post.inspect().transients.physical === 0,
      "Hidden bloom targets remained allocated",
    );
    check(scene.post.inspect().passes.length === 1, "Disabled glow still ran");
    check(off[near] === neutral[near], "Bloom leaked into a disabled frame");
    const ui = await scene.paint(
      { saturation: 0, bloom: 1, antialias: true, exposure: 0 },
      64,
      true,
    );
    check(
      ui.slice(center, center + 4).join(",") === "0,255,255,255" && ui[center + 12] === 0,
      "UI affected by post processing",
    );
    const tiny = await scene.paint({ bloom: 0.25 }, 1);
    check(
      tiny.every((c, i) => c === tiny[i % 4]),
      "One pixel bloom produced uneven color",
    );
  } finally {
    scene.destroy();
  }
}

export async function checkPostFormats(device: GPUDevice) {
  for (const format of ["rgba8unorm-srgb", "bgra8unorm", "bgra8unorm-srgb"] as const) {
    const scene = setup(device, format);
    try {
      const baseline = await scene.paint(false);
      const copy = await scene.paint({});
      check(
        copy.every((c, i) => Math.abs(c - baseline[i]) <= 2),
        `Incorrect color transfer in ${format}`,
      );
    } finally {
      scene.destroy();
    }
  }
}

function denied(action: () => void) {
  try {
    action();
  } catch (error) {
    if (error instanceof BudgetError) return;
    throw error;
  }
  throw Error("Exceeded post-processing budget");
}

export async function checkPostBudget(device: GPUDevice) {
  const format = "rgba8unorm";
  const memory = new Memory({ vram: 16432 });
  const post = new PostProcessor(device, format, { memory });
  const target = device.createTexture({
    format,
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const draw = (bloom: number) => {
    const encoder = device.createCommandEncoder();
    post.render(encoder, target.createView(), { bloom });
    device.queue.submit([encoder.finish()]);
  };
  try {
    post.source(64, 64);
    denied(() => post.source(66, 66));
    draw(0);
    denied(() => draw(1));
    check(post.inspect().passes.length === 1, "Denied bloom destroyed the old render plan");
    check(memory.status().vram.used === 16432, "Scene or uniforms missing");
    draw(0);
  } finally {
    target.destroy();
    post.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Post leak after budget failure");
}

export async function checkPostResize(device: GPUDevice) {
  const memory = new Memory();
  const format = "bgra8unorm";
  const post = new PostProcessor(device, format, { memory });
  const target = device.createTexture({
    format,
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  try {
    post.source(31, 31);
    const encoder = device.createCommandEncoder();
    post.render(encoder, target.createView(), { bloom: 0.2 });
    device.queue.submit([encoder.finish()]);
    check(memory.status().vram.used === 6612, "Odd-sized bloom allocation mismatch");
    post.source(1, 1);
    check(memory.status().vram.pending === 6564, "Old scene released before GPU completion");
    await device.queue.onSubmittedWorkDone();
    check(memory.status().vram.used === 52, "Resize retained the old bloom chain");
  } finally {
    target.destroy();
    post.destroy();
    post.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Post leak after resize");
}

async function centerRed(device: GPUDevice, texture: GPUTexture) {
  const buffer = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  try {
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture, origin: [32, 32] }, { buffer }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    return new Uint16Array(buffer.getMappedRange())[0];
  } finally {
    buffer.destroy();
  }
}

export async function checkHDR(device: GPUDevice) {
  const scene = setup(device, "rgba8unorm", true);
  const sdr = setup(device, "rgba8unorm");
  try {
    check(scene.post.sceneFormat === "rgba16float", "HDR scene format is not floating point");
    const neutral = await scene.paint({});
    const directly = await sdr.paint(false);
    check(
      neutral.every((c, i) => Math.abs(c - directly[i]) <= 2),
      "Deferred tone mapping changed color",
    );
    const threshold = { bloom: 0.35, threshold: 3 };
    const dark = await scene.paint(threshold);
    const bright = await scene.paint(threshold, 64, false, 8, true);
    const red = await centerRed(device, scene.post.sourceTexture());
    check(red === 0x4800, "Expected a linear emissive value of 8 in the scene");
    const near = (51 * 64 + 32) * 4;
    check(dark[near] === 0 && bright[near] > 35, "Scene brightness above 1 did not drive bloom");
    const detail = await scene.paint(
      { upscale: true, antialias: true, sharpness: 0.8, exposure: 0.25 },
      64,
      false,
      8,
    );
    check(
      Math.abs(detail[center] - neutral[center]) <= 2,
      "Detail pass clipped HDR before exposure",
    );
    const overlay = await scene.paint({ ...threshold, exposure: 0 }, 64, true, 8);
    check(
      overlay.slice(center, center + 4).join(",") === "0,255,255,255" && overlay[center + 12] === 0,
      "HDR altered the UI",
    );
  } finally {
    sdr.destroy();
    scene.destroy();
  }
}

export async function checkHDRBudget(device: GPUDevice) {
  const memory = new Memory({ vram: 32816 });
  const post = new PostProcessor(device, "rgba8unorm-srgb", { hdr: true, memory });
  try {
    post.source(64, 64);
    check(memory.status().vram.used === 32816, "HDR must reserve eight bytes per texel");
    denied(() => post.source(65, 65));
    check(post.sourceTexture().width === 64, "Failed resize replaced the HDR source");
  } finally {
    post.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "HDR allocation leaked");
}

export async function checkHDRSky(device: GPUDevice) {
  const post = new PostProcessor(device, "bgra8unorm-srgb", { hdr: true });
  const renderer = new Renderer(device, post.sceneFormat, {
    shadowSize: 32,
    skyWGSL: "return vec3f(8.0);",
  });
  const target = device.createTexture({
    format: "bgra8unorm-srgb",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  try {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, post.source(64, 64), {
      width: 64,
      height: 64,
      batches: [],
      camera: { position: [0, 0, -1], viewProjection: identity },
      environment: { exposure: 0.5 },
    });
    post.render(encoder, target.createView());
    device.queue.submit([encoder.finish()]);
    const red = await centerRed(device, post.sourceTexture());
    check(red === 0x4400, "Sky pre-exposure was not linear");
  } finally {
    target.destroy();
    renderer.destroy();
    post.destroy();
  }
}

export async function checkTemporalScene(device: GPUDevice) {
  const scene = setup(device, "rgba8unorm", true, true);
  try {
    const image = await scene.paint({ bloom: 0.2, threshold: 1.5 }, 64, true, 8);
    const color = scene.post.sourceTexture();
    const { depth, motion, reset } = scene.renderer.temporalInputs();
    check(
      reset &&
        color.format === "rgba16float" &&
        depth.format === "depth32float" &&
        motion.format === "rg16float",
      "Temporal input formats mismatch",
    );
    for (const texture of [color, depth, motion]) {
      check(
        texture.width === 64 && texture.height === 64 && texture.sampleCount === 1,
        "Temporal frame dimensions mismatch",
      );
      check(
        Boolean(texture.usage & GPUTextureUsage.TEXTURE_BINDING),
        "Temporal input cannot be sampled",
      );
    }
    check(
      (await centerRed(device, color)) === 0x4800,
      "Display or UI changed the temporal scene color",
    );
    check(
      image.slice(center, center + 4).join(",") === "0,255,255,255",
      "Temporal output altered the overlay",
    );
  } finally {
    scene.destroy();
  }
}
export {
  checkExposureAbort,
  checkExposureAgent,
  checkExposureBudget,
  checkExposureHistogram,
  checkExposureResponse,
  checkExposureStripes,
  checkExposureToggle,
} from "./exposure-browser.ts";
export {
  checkFilmBalance,
  checkFilmBudget,
  checkFilmCurve,
  checkFilmEmission,
  checkFilmHighlights,
  checkFilmOutput,
  checkFilmPostSettings,
  checkFilmSaturation,
  checkFilmSettings,
  checkFilmSurfaceHighlights,
  checkFilmTexture,
} from "./film-browser.ts";
