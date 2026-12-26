/// <reference lib="es2025.float16" />
import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";

export async function sample(
  device: GPUDevice,
  memory: Optional<Memory>,
  texture: GPUTexture,
  x = 0,
  y = 0,
  width = texture.width,
  height = texture.height,
) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x + width > texture.width ||
    y + height > texture.height
  )
    throw RangeError("Sample is outside the sky panorama");
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const size = (height - 1) * bytesPerRow + width * 8;
  if (size > device.limits.maxBufferSize) throw RangeError("Panorama exceeds readback limits");
  const ticket = memory?.reserve("Sky readback", { vram: size, ram: size + width * height * 16 });
  let buffer: Optional<GPUBuffer>;
  try {
    buffer = device.createBuffer({
      size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture, origin: [x, y] }, { buffer, bytesPerRow }, [
      width,
      height,
    ]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const packed = new Float16Array(buffer.getMappedRange());
    const data = new Float32Array(width * height * 4);
    for (let i = 0; i < height; i++) {
      const start = (i * bytesPerRow) / 2;
      data.set(packed.subarray(start, start + width * 4), i * width * 4);
    }
    return { width, height, data };
  } finally {
    buffer?.destroy();
    ticket?.release(buffer ? device.queue.onSubmittedWorkDone() : undefined);
  }
}
