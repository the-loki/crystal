import { ParticlePool, ParticleRenderer } from "@crystal/effects";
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
