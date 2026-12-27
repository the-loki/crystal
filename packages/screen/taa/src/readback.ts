/// <reference lib="es2025.float16" />
import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";

export async function readPixel(
  device: GPUDevice,
  memory: Optional<Memory>,
  slot: { color: GPUTexture; depth: GPUTexture },
  x: number,
  y: number,
  label: "TAA" | "TSR",
) {
  const { color, depth } = slot;
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(y) ||
    x < 0 ||
    y < 0 ||
    x >= color.width ||
    y >= color.height
  )
    throw RangeError("Expected integer pixel coordinates within the history");
  const reservation = memory?.reserve(`${label} sample`, { ram: 12, vram: 12 });
  let buffer: Optional<GPUBuffer>;
  try {
    buffer = device.createBuffer({
      size: 12,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = device.createCommandEncoder();
    const origin = { x, y };
    encoder.copyTextureToBuffer({ texture: color, origin }, { buffer }, [1, 1]);
    encoder.copyTextureToBuffer({ texture: depth, origin }, { buffer, offset: 8 }, [1, 1]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const bytes = buffer.getMappedRange();
    const [r, g, b, age] = new Float16Array(bytes, 0, 4);
    return {
      x,
      y,
      color: [r, g, b] as const,
      age,
      depth: Math.abs(new Float32Array(bytes, 8, 1)[0]),
    };
  } finally {
    buffer?.destroy();
    reservation?.release(buffer ? device.queue.onSubmittedWorkDone() : undefined);
  }
}
