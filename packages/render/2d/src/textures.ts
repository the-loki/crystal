import type { Optional } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";

export class SpriteTextures {
  #device: GPUDevice;
  #memory: Optional<Memory>;
  #owned = new Map<GPUTexture, Optional<Reservation>>();
  #destroyed = false;

  constructor(device: GPUDevice, memory?: Memory) {
    this.#device = device;
    this.#memory = memory;
  }

  paint(
    label: string,
    width: number,
    height: number,
    draw: (c: OffscreenCanvasRenderingContext2D) => void,
    format: "rgba8unorm" | "rgba8unorm-srgb" = "rgba8unorm",
  ) {
    if (this.#destroyed) throw Error("Sprite textures are destroyed");
    const max = this.#device.limits.maxTextureDimension2D;
    if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= max))
      throw RangeError("Invalid sprite texture dimensions");
    const bytes = width * height * 4;
    const ram = this.#memory?.reserve(`${label} canvas`, { ram: bytes });
    let vram: Optional<Reservation>,
      source: Optional<OffscreenCanvas>,
      texture: Optional<GPUTexture>;
    try {
      vram = this.#memory?.reserve(label, { vram: bytes });
      source = new OffscreenCanvas(width, height);
      // Some accelerated canvas backends silently copy transparent pixels into WebGPU.
      const ctx = source.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw Error("Offscreen texture painting is unavailable");
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      draw(ctx);
      const size = [width, height];
      texture = this.#device.createTexture({
        label,
        size,
        format,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      this.#device.queue.copyExternalImageToTexture({ source }, { texture }, size);
      this.#owned.set(texture, vram);
      return texture;
    } catch (error) {
      texture?.destroy();
      vram?.release();
      throw error;
    } finally {
      if (source) source.width = source.height = 0;
      ram?.release();
    }
  }

  release(texture: GPUTexture) {
    if (!this.#owned.has(texture)) return;
    texture.destroy();
    this.#owned.get(texture)?.release(this.#device.queue.onSubmittedWorkDone());
    this.#owned.delete(texture);
  }

  destroy() {
    this.#destroyed = true;
    for (const texture of this.#owned.keys()) this.release(texture);
  }
}
