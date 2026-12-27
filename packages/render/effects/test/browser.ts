import { FireworkRenderer, ParticlePool, ParticleRenderer } from "@crystal/effects";
import { readPixels } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";

export async function checkParticles(device: GPUDevice) {
  const format = "rgba8unorm";
  const target = device.createTexture({
    format,
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pool = new ParticlePool(8);
  const pass = new ParticleRenderer(device, format, 8);
  const viewProjection = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  async function center() {
    const view = target.createView();
    const encoder = device.createCommandEncoder();
    encoder
      .beginRenderPass({
        colorAttachments: [{ view, loadOp: "clear", clearValue: [0, 0, 0, 1], storeOp: "store" }],
      })
      .end();
    pass.render(encoder, view, pool, viewProjection, 64, 64);
    device.queue.submit([encoder.finish()]);
    return (await readPixels(device, target)).data[4 * (32 * 64 + 32)];
  }
  try {
    pool.emit({ life: 0.5, size: 20, color: [1, 0, 0], origin: [0, 0, 0.5] }, 1);
    if ((await center()) < 180) throw Error("No particle at the emitter");
    pool.update(0.5);
    if ((await center()) !== 0) throw Error("Stale instance after expiration");
  } finally {
    target.destroy();
    pass.destroy();
  }
}

export async function checkParticleMemory(device: GPUDevice) {
  const bytes = 80 + 32 * 8;
  const low = new Memory({ vram: bytes - 1 });
  let failed = false;
  try {
    const renderer = new ParticleRenderer(device, "rgba8unorm", 8, low);
    renderer.destroy();
  } catch (error) {
    if (!(error instanceof BudgetError)) throw error;
    failed = true;
  }
  if (!failed || low.status().count) throw Error("Particle renderer allocated beyond its budget");
  const memory = new Memory({ ram: bytes, vram: bytes });
  const renderer = new ParticleRenderer(device, "rgba8unorm", 8, memory);
  const status = memory.status();
  if (status.ram.pinned !== bytes || status.vram.pinned !== bytes)
    throw Error("Missing particle upload buffers");
  renderer.destroy();
  renderer.destroy();
  const retiring = memory.status();
  if (retiring.ram.used || retiring.vram.pending !== bytes)
    throw Error("Particle staging was not retired separately");
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Particle renderer leaked its allocation");
}

export async function checkFireworkTrails(device: GPUDevice) {
  const memory = new Memory({ ram: 1024, vram: 1024 });
  const renderer = new FireworkRenderer(device, "rgba8unorm", { memory });
  const format = "rgba8unorm";
  const target = device.createTexture({
    size: [151, 131],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const depth = device.createTexture({
    size: [151, 131],
    format: "depth32float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const view = target.createView();
  const z = depth.createView();
  const projection = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.15, 0, 0, 0, 0.5, 1]);
  async function draw(age: number, covered = false) {
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [{ view, loadOp: "clear", storeOp: "store" }],
      depthStencilAttachment: {
        view: z,
        depthClearValue: covered ? 1 : 0,
        depthLoadOp: "clear",
        depthStoreOp: "discard",
      },
    });
    renderer.draw(pass, projection, 151, 131, [
      { origin: [0, 0, 0], radius: 0.72, age, color: [1, 0.4, 0.1], seed: 7 },
    ]);
    pass.end();
    device.queue.submit([encoder.finish()]);
    return (await readPixels(device, target)).data;
  }
  function bright(data: Uint8Array) {
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 50) count++;
    return count;
  }
  try {
    const peak = await draw(0.72);
    const repeated = await draw(0.72);
    if (!peak.every((v, i) => v === repeated[i])) throw Error("Paused fireworks changed");
    const visible = bright(peak);
    if (visible < 300 || visible <= bright(await draw(2.3)))
      throw Error("Missing trails or fading");
    if (bright(await draw(0.72, true)) || bright(await draw(3.5)))
      throw Error("Occluded or expired sparks survived");
  } finally {
    target.destroy();
    depth.destroy();
    renderer.destroy();
    renderer.destroy();
  }
  if (!memory.status().vram.pending) throw Error("Submitted uniforms released early");
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Fireworks retained memory");
  const low = new Memory({ vram: 1 });
  try {
    new FireworkRenderer(device, format, { memory: low });
  } catch (error) {
    if (error instanceof BudgetError && !low.status().count) return;
    throw error;
  }
  throw Error("Over-budget fireworks allocated");
}

export * from "./rain.ts";
