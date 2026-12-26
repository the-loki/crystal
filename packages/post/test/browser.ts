import { type PostOptions, PostProcessor } from "@crystal/post";
import { Renderer } from "@crystal/renderer";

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

function setup(device: GPUDevice, format: GPUTextureFormat) {
  const renderer = new Renderer(device, format, { shadowSize: 32 });
  const post = new PostProcessor(device, format);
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
  async function paint(settings: PostOptions | false, size = 64, ui = false) {
    const encoder = device.createCommandEncoder();
    const view = target.createView();
    const source = settings === false ? view : post.source(size, size);
    renderer.render(encoder, source, {
      width: size,
      height: size,
      shadows: false,
      msaa: false,
      camera: { position: [0, 0, -1], viewProjection: identity },
      batches: [{ mesh, instances: [{ model: identity, tint: [1, 0.2, 0.04], emissive: 2 }] }],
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
    const off = await scene.paint({});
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
