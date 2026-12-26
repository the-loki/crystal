import { ParticlePool, ParticleRenderer } from "@crystal/effects";
import { readPixels } from "@crystal/gpu";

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
