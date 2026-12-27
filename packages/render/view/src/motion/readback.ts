/// <reference lib="es2025.float16" />
import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import type { Resources } from "./gpu.ts";

export async function sample(
  device: GPUDevice,
  r: Resources,
  motion: Optional<GPUTexture>,
  x: number,
  y: number,
  memory?: Memory,
) {
  const readable = motion && motion.usage & GPUTextureUsage.COPY_SRC;
  const size = readable ? 12 : 8;
  const { values: v } = r;
  const scale = v[12],
    factor = v[10],
    limit = v[11];
  const ticket = memory?.reserve("Motion sample", { vram: size, ram: size });
  try {
    const buffer = device.createBuffer({
      size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = device.createCommandEncoder();
      const origin: [number, number, number] = [Math.floor(x / scale), Math.floor(y / scale), 0];
      encoder.copyTextureToBuffer({ texture: r.layer, origin }, { buffer }, [1, 1]);
      if (readable && motion) {
        const input = (q: number, n: number, d: number, j: number) =>
          Math.max(0, Math.min(n - 1, Math.floor(((q + 0.5) * n) / d + j)));
        const u = input(x, r.vw, r.w, v[8]);
        const w = input(y, r.vh, r.h, v[9]);
        encoder.copyTextureToBuffer(
          { texture: motion, origin: [u, w, 0] },
          { buffer, offset: 8 },
          [1, 1],
        );
      }
      device.queue.submit([encoder.finish()]);
      await buffer.mapAsync(GPUMapMode.READ);
      const [red, green, blue, coverage, vx, vy] = new Float16Array(buffer.getMappedRange());
      const color = coverage ? [red / coverage, green / coverage, blue / coverage] : [0, 0, 0];
      if (!readable) return { color, coverage };
      const velocity = [(vx * r.w) / r.vw, (vy * r.h) / r.vh];
      const radius = Math.min(limit, Math.hypot(...velocity) * factor);
      return { color, coverage, velocity, radius };
    } finally {
      buffer.destroy();
    }
  } finally {
    ticket?.release();
  }
}
