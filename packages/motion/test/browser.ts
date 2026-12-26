/// <reference lib="es2025.float16" />

import { Catalog } from "@crystal/agent";
import { box, camera, transform } from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { MotionBlur, type MotionMode, motionSize } from "@crystal/motion";
import { motionOperations } from "@crystal/motion/agent";
import { Memory } from "@crystal/resources";
import { TemporalAA, TemporalUpscaler } from "@crystal/taa";
import { SceneView } from "@crystal/view";

function check(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
const width = 130,
  height = 66;
const source = /*wgsl*/ `
@vertex fn tri(@builtin(vertex_index)i:u32)->@builtin(position) vec4f {
  return vec4f(vec2f(f32((i<<1)&2),f32(i&2))*2.-1.,0.,1.);
}
@fragment fn color(@builtin(position) p:vec4f)->@location(0) vec4f{
  var c=vec3f(0.);
  if(p.y<16.){
    if(p.x>=48.&&p.x<62.){c.r=4.;}else if(p.x<64.||(p.x>=72.&&p.x<76.)){c.b=3.;}
  } else if(p.y<32.) {
    if(p.x>=50.&&p.x<68.) {c.g=4.;}
  } else if(p.y<48.) {
    c=select(vec3f(3.,0.,0.),vec3f(0.,0.,2.),p.x>=64.);
  } else if(p.x>=72.&&p.x<76.){c.b=3.;}
  return vec4f(c,.5);
}
struct Surface{
 @builtin(frag_depth) z:f32,
 @location(0) velocity:vec2f,
 @location(1) mask:f32,
}
override scale:f32=1.;
override elapsed:f32=1.;
override inverted:f32=0.;
@fragment fn field(@builtin(position) p:vec4f)->Surface{
 let v=p.xy*scale;
 var d=.9;
 var x=-32.;
 if(v.y<16.){
   if(v.x>=48.&&v.x<62.){x=0.;d=.25;}
 }else if(v.y<32.){
   if(v.x>=50.&&v.x<68.){x=32.;d=.31;}else{x=0.;}
 }else if(v.y<48.){
   if(v.x<64.){d=.25;if(v.y>=40.){x=32.;}}
 }
 if(inverted>0.){d=(1.-d)*1e-8;}
 return Surface(d,vec2f(x*elapsed/scale,0.),select(0.,1.,v.y>=48.));
}`;

function fixture(device: GPUDevice, scale: number, elapsed = 1, invertedDepth = false) {
  const module = device.createShaderModule({ code: source });
  function pass(entryPoint: string, formats: GPUTextureFormat[], depth = false) {
    return device.createRenderPipeline({
      layout: "auto",
      vertex: { module, entryPoint: "tri" },
      fragment: {
        module,
        entryPoint,
        targets: formats.map((format) => ({ format })),
        constants: { scale, elapsed, inverted: Number(invertedDepth) },
      },
      ...(depth && {
        depthStencil: { format: "depth32float", depthCompare: "always", depthWriteEnabled: true },
      }),
    });
  }
  const paint = pass("color", ["rgba16float"]);
  const draw = pass("field", ["rg16float", "r8unorm"], true);
  const make = (format: GPUTextureFormat, ratio = scale) =>
    device.createTexture({
      size: [width / ratio, height / ratio],
      format,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    });
  const hdr = make("rgba16float", 1),
    depth = make("depth32float"),
    motion = make("rg16float"),
    reactive = make("r8unorm");
  const inputs = {
    depth,
    motion,
    invertedDepth,
    jitter: [0, 0] as const,
    preExposure: 1,
    reset: false,
  };
  const bytesPerRow = 1280;
  const buffer = device.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  function color(texture: GPUTexture): GPURenderPassColorAttachment {
    return { view: texture.createView(), loadOp: "clear", storeOp: "store" };
  }
  function setup(encoder: GPUCommandEncoder) {
    const image = encoder.beginRenderPass({ colorAttachments: [color(hdr)] });
    image.setPipeline(paint);
    image.draw(3);
    image.end();
    const field = encoder.beginRenderPass({
      colorAttachments: [color(motion), color(reactive)],
      depthStencilAttachment: {
        view: depth.createView(),
        depthLoadOp: "clear",
        depthStoreOp: "store",
        depthClearValue: 1,
      },
    });
    field.setPipeline(draw);
    field.draw(3);
    field.end();
  }
  async function render(blur: MotionBlur, dt = 1 / 60, reset = false) {
    submitCommands(device, (e) => {
      setup(e);
      blur.render(e, hdr, { ...inputs, reset }, { dt, reactive });
      e.copyTextureToBuffer({ texture: hdr }, { buffer, bytesPerRow }, [width, height]);
    });
    await buffer.mapAsync(GPUMapMode.READ);
    const data = new Float16Array(buffer.getMappedRange()).slice();
    buffer.unmap();
    return (x: number, y: number, c = 0) => data[y * (bytesPerRow / 2) + 4 * x + c];
  }
  return {
    render,
    inputs,
    hdr,
    destroy() {
      for (const item of [hdr, motion, depth, reactive, buffer]) item.destroy();
    },
  };
}

async function pixels(device: GPUDevice, mode: MotionMode, scale: number, inverted = false) {
  const test = fixture(device, scale, 1, inverted);
  const memory = new Memory();
  const blur = new MotionBlur(device, { memory, mode, shutter: 0.5 });
  try {
    const result = await test.render(blur);
    const s = blur.inspect();
    const cost = motionSize(width, height, width / scale, height / scale, mode);
    check(s.valid && s.layerBytes === cost.layerBytes, "Motion surface size mismatch");
    check(
      memory.usage().vram.used === cost.layerBytes + cost.tileBytes + cost.uniformBytes,
      "Incorrect memory accounting",
    );
    const peak = result(73, 8, 2),
      trail = result(69, 8, 2);
    check(
      peak > 0.15 && peak < 2.4 && trail > 0.12,
      `Expected a blurred HDR stripe (${peak}, ${trail})`,
    );
    check(result(73, 8, 3) === 0.5, "Motion blur changed alpha");
    for (let x = 48; x < 62; x++) {
      check(
        result(x, 8, 0) === 4 && result(x, 8, 2) === 0,
        `Static foreground was painted over at ${x}`,
      );
    }
    check(result(46, 8, 0) < 0.03, "Stationary foreground bled onto the road");
    check(result(46, 24, 1) > 0.01, "Moving silhouette failed to cover background");
    check(result(50, 24, 1) > 1.7, "Foreground vanished");
    check(
      result(62, 44, 2) < 0.02 && result(66, 44, 0) < 0.02,
      "Opposite velocities bled across a depth edge",
    );
    check(
      result(62, 36, 2) > 0.14 && result(66, 36, 0) > 0.14,
      "Coherent motion left a hard cut-out at an occlusion",
    );
    check(result(50, 24, 1) < 3.75, "Moving foreground was opaque at the silhouette");
    check(
      result(73, 56, 2) === 3 && result(70, 56, 2) === 0,
      "Reactive mask failed to protect a transparent layer",
    );
    const p = await blur.sample(73, 8);
    check(
      p.velocity?.[0] === -32 && p.velocity[1] === 0 && p.radius === 8,
      "Motion diagnosis lost output-pixel direction or scale",
    );
    check(p.coverage > 0.5 && p.color[2] > 0, "Missing motion diagnostic");
    const still = await test.render(blur, 0);
    check(still(73, 8, 2) === 3 && !blur.inspect().valid, "Stale motion at zero time");
    const reset = await test.render(blur, 1 / 60, true);
    check(reset(73, 8, 2) === 3 && !blur.inspect().valid, "Blurred a camera cut");
    const jump = await test.render(blur, 0.5);
    check(jump(73, 8, 2) === 3 && !blur.inspect().valid, "Blurred a time jump");
    blur.configure({ mode: "off" });
    const off = await test.render(blur);
    check(off(73, 8, 2) === 3 && !memory.status().count, "Bypass retained resources");
  } finally {
    blur.destroy();
    blur.destroy();
    test.destroy();
    await device.queue.onSubmittedWorkDone();
    check(!memory.status().count, "Motion resources leaked");
  }
}
export async function checkMotionPixels(device: GPUDevice) {
  for (const scale of [1, 2])
    for (const mode of ["half", "full"] as const) {
      await pixels(device, mode, scale);
      await pixels(device, mode, scale, true);
    }
}

async function renderScene(device: GPUDevice, tsr: boolean) {
  const memory = new Memory();
  const temporal = tsr
    ? new TemporalUpscaler(device, { memory })
    : new TemporalAA(device, { memory });
  const view = new SceneView(device, "rgba8unorm", { memory, temporal, shadowSize: 4 });
  const model = view.renderer.createMesh(box([2, 2, 0.5]));
  const target = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const blur = new MotionBlur(device, { memory });
  const detach = blur.attach(view);
  const catalog = new Catalog();
  const remove = catalog.install(motionOperations(blur));
  const read = catalog.connect(["read"]),
    write = catalog.connect(["debug", "write"]);
  function frame(t: number, eye: number, x: number, cut = false, abort = false, exposure = 1) {
    const cam = camera({ position: [eye, 0, 5], target: [eye, 0, 0], aspect: width / height });
    submitCommands(device, (e) => {
      view.render(e, target.createView(), {
        width,
        height,
        camera: cam,
        time: t / 60,
        resetHistory: cut,
        environment: { exposure },
        shadows: false,
        batches: [
          { mesh: model, instances: [{ motionId: 9, model: transform([x, 0, 0]), emissive: 2 }] },
        ],
      });
      if (abort) throw Error("cancel");
    });
  }
  try {
    check(
      view.graph.inspect().passes.join("|") ===
        `Forward|${tsr ? "TSR" : "TemporalAA"}|Motion blur|Grade`,
      "Incorrect motion graph order",
    );
    frame(0, 0, 0);
    check(blur.inspect().layerBytes === 0, "Allocated blur before the first moving frame");
    frame(1, 0, 0.82);
    const obj = await blur.sample(69, 32);
    check(obj.coverage > 0.3, "Moving object had no velocity");
    const count = blur.inspect().frame;
    frame(1, 0, 0.82);
    check(
      blur.inspect().reused && blur.inspect().frame === count,
      "Same-frame preview lost its motion",
    );
    check(!(await blur.sample(69, 32)).velocity, "Reported a redraw velocity for a cached layer");
    blur.configure({ shutter: 0.34 });
    frame(1, 0, 0.82);
    check(blur.inspect().reused, "An unchanged setting invalidated the paused preview");
    frame(1, 0.2, 0.82);
    check(!blur.inspect().valid, "A different camera reused the layer");
    frame(2, 1.1, 0.82);
    check((await blur.sample(65, 32)).coverage > 0.3, "Moving camera had no blur");
    check((await read.invoke("motion.stats", {})).ok, "Motion not observable");
    check(!(await read.invoke("motion.set", { mode: "off" })).ok, "Missing motion permissions");
    check(
      !(await read.invoke("motion.sample", { x: 0, y: 0 })).ok,
      "Missing diagnostic permissions",
    );
    check(
      !(await write.invoke("motion.sample", { x: width, y: 0 })).ok,
      "Sample outside target accepted",
    );
    check(
      (await write.invoke("motion.sample", { x: width - 1, y: height - 1 })).ok,
      "Last sample not readable",
    );
    check(!(await write.invoke("motion.set", { samples: 37 })).ok, "Accepted unbounded work");
    check(
      (await write.invoke("motion.set", { samples: 13 })).ok && !blur.inspect().valid,
      "Old samples survived a settings change",
    );
    frame(3, 2, 0, true);
    check(!blur.inspect().valid, "History reset did not skip motion");
    const before = blur.inspect().frame;
    let failed = false;
    try {
      frame(4, 1, 0, false, true);
    } catch {
      failed = true;
    }
    check(
      failed && blur.inspect().frame === before && !blur.inspect().valid,
      "Aborted frame left motion data",
    );
    frame(5, 0, 0);
    check(!blur.inspect().valid, "Aborted projection leaked into the next frame");
    if (tsr) view.graph.select({ resolution: "native" });
    frame(6, 0, 0.44);
    frame(7, 0, 0.9);
    check(blur.inspect().inputWidth === width, "Display and motion dimensions diverged");
    frame(7, 0, 0.9, false, false, 2);
    check(!blur.inspect().valid, "A layer with stale pre-exposure survived");
    detach();
    check(
      !view.graph.inspect().passes.includes("Motion blur") && !blur.inspect().layerBytes,
      "Detached effect retained its resources",
    );
  } finally {
    remove();
    detach();
    blur.destroy();
    view.destroy();
    target.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Motion graph leaked resources");
  }
}
export async function checkMotionGraph(device: GPUDevice) {
  await renderScene(device, true);
  await renderScene(device, false);
}

export async function checkMotionLimits(device: GPUDevice) {
  const test = fixture(device, 1);
  const memory = new Memory({ vram: 64 });
  const blur = new MotionBlur(device, { memory });
  const plain = new SceneView(device, "rgba8unorm", { shadowSize: 4 });
  try {
    let failed = false;
    try {
      blur.attach(plain);
    } catch {
      failed = true;
    }
    check(failed, "Attached motion blur without a velocity buffer");
    failed = false;
    try {
      await test.render(blur);
    } catch (e) {
      failed = e instanceof Error && e.name === "BudgetError";
    }
    check(
      failed && !memory.status().count && !blur.inspect().valid,
      "Budget rejection was not atomic",
    );
    blur.configure({ mode: "off" });
    await test.render(blur);
  } finally {
    plain.destroy();
    blur.destroy();
    test.destroy();
  }
}

export async function checkMotionFrameRates(device: GPUDevice) {
  const normal = fixture(device, 1),
    fast = fixture(device, 1, 0.5);
  const memory = new Memory({ vram: 55_000 });
  const blur = new MotionBlur(device, { memory });
  try {
    const initial = await normal.render(blur, 1 / 60);
    const state = memory.usage();
    const other = await fast.render(blur, 1 / 120);
    for (let x = 64; x <= 88; x++)
      check(initial(x, 8, 2) === other(x, 8, 2), "Motion changed with the frame rate");
    check(
      memory.usage().vram.peak === state.vram.peak && memory.usage().ram.peak === state.ram.peak,
      "Changed input identities reallocated scratch",
    );
    blur.configure({ mode: "full" });
    let failed = false;
    try {
      await normal.render(blur);
    } catch (e) {
      failed = e instanceof Error && e.name === "BudgetError";
    }
    check(
      failed && !blur.inspect().valid && memory.usage().vram.used === state.vram.used,
      "Resize failure leaked resources",
    );
    blur.configure({ mode: "half" });
    check(
      (await normal.render(blur))(73, 8, 2) === initial(73, 8, 2),
      "Failed to recover old layout",
    );
    blur.configure({ shutter: 0 });
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0 && !blur.inspect().valid, "Closed shutter retained memory");
  } finally {
    blur.destroy();
    normal.destroy();
    fast.destroy();
  }
}
