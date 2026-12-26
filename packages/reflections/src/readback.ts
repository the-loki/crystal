/// <reference lib="es2025.float16" />
import type { Memory } from "@crystal/resources";
export async function sample(
  device: GPUDevice,
  texture: GPUTexture,
  x: number,
  y: number,
  memory?: Memory,
) {
  const ticket = memory?.reserve("Read reflection", { vram: 8, ram: 8 });
  try {
    const buffer = device.createBuffer({
      size: 8,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const e = device.createCommandEncoder();
      e.copyTextureToBuffer({ texture, origin: [x, y, 0] }, { buffer }, [1, 1]);
      device.queue.submit([e.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const [r, g, b, confidence] = new Float16Array(buffer.getMappedRange());
      return { delta: [r, g, b], confidence };
    } finally {
      buffer.destroy();
    }
  } finally {
    ticket?.release();
  }
}
