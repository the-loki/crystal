import type { Optional } from "@crystal/core";
import { submitCommands } from "@crystal/gpu";
import { type Memory, textureBytes } from "@crystal/resources";
import { downsample, type TextureKind } from "./mips.ts";

export { prepareMipmaps, type TextureKind } from "./mips.ts";
export interface TextureOptions {
  label?: string;
  kind?: TextureKind;
  mipmaps?: boolean;
}
interface Dimensions {
  width: number;
  height: number;
}
export interface TextureData extends Dimensions {
  data: Uint8Array<ArrayBuffer>;
}
export interface Texture {
  readonly texture: GPUTexture;
  readonly view: GPUTextureView;
  readonly bytes: number;
  destroy(): void;
}

function plan(
  device: GPUDevice,
  { width, height }: Dimensions,
  { mipmaps = true, label = "Material texture", kind = "color" }: TextureOptions,
) {
  if (
    ![width, height].every(
      (v) => Number.isInteger(v) && v > 0 && v <= device.limits.maxTextureDimension2D,
    ) ||
    !["color", "data", "normal"].includes(kind)
  )
    throw RangeError("Invalid texture dimensions or kind");
  const mipLevelCount = mipmaps ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1;
  const format = kind === "color" ? "rgba8unorm-srgb" : "rgba8unorm";
  const bytes = textureBytes({ width, height, mipLevelCount, format });
  return { format, bytes, mipLevelCount, label, kind } as const;
}

function transfer(device: GPUDevice, texture: GPUTexture, source: ImageBitmap | TextureData) {
  const { width, height } = source;
  if ("data" in source) {
    if (source.data.byteLength !== width * height * 4)
      throw RangeError("Expected packed RGBA8 pixel data");
    device.queue.writeTexture({ texture }, source.data, { bytesPerRow: 4 * width }, [
      width,
      height,
    ]);
  } else device.queue.copyExternalImageToTexture({ source }, { texture }, [width, height]);
}

export class Textures {
  private readonly device: GPUDevice;
  private readonly memory: Optional<Memory>;
  private readonly owned = new Set<Texture>();
  private readonly build = new Map<TextureKind, ReturnType<typeof downsample>>();
  private destroyed = false;
  constructor(device: GPUDevice, { memory }: { memory?: Memory } = {}) {
    this.device = device;
    this.memory = memory;
  }
  private active() {
    if (this.destroyed) throw Error("Texture loader destroyed");
  }
  private mips(texture: GPUTexture, kind: TextureKind) {
    let filter = this.build.get(kind);
    if (!filter) {
      filter = downsample(this.device, kind, texture.format);
      this.build.set(kind, filter);
    }
    submitCommands(this.device, filter(texture), "Filter mip chain");
  }
  upload(source: ImageBitmap | TextureData, options: TextureOptions = {}): Texture {
    this.active();
    const { device } = this;
    const { width, height } = source;
    const { format, bytes, mipLevelCount, label, kind } = plan(device, source, options);
    const ticket = this.memory?.reserve(label, { vram: bytes });
    try {
      const texture = device.createTexture({
        label,
        format,
        size: [width, height],
        mipLevelCount,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.COPY_DST |
          GPUTextureUsage.COPY_SRC |
          GPUTextureUsage.RENDER_ATTACHMENT,
      });
      try {
        transfer(device, texture, source);
        if (mipLevelCount > 1) this.mips(texture, kind);
        const result: Texture = {
          texture,
          bytes,
          view: texture.createView(),
          destroy: () => {
            if (!this.owned.delete(result)) return;
            texture.destroy();
            ticket?.release(device.queue.onSubmittedWorkDone());
          },
        };
        this.owned.add(result);
        return result;
      } catch (e) {
        texture.destroy();
        throw e;
      }
    } catch (e) {
      ticket?.release(device.queue.onSubmittedWorkDone());
      throw e;
    }
  }
  async decode(blob: Blob, options: TextureOptions & Dimensions & { signal?: AbortSignal }) {
    this.active();
    const { width, height, signal } = options;
    signal?.throwIfAborted();
    plan(this.device, options, options);
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(blob.type) ||
      blob.size > 64 * 1024 ** 2
    )
      throw RangeError("Expected PNG, JPEG or WebP up to 64 MiB");
    const scratch = this.memory?.reserve("Image decoding", { ram: blob.size + width * height * 4 });
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "none",
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
      });
      try {
        signal?.throwIfAborted();
        if (bitmap.width !== width || bitmap.height !== height)
          throw RangeError("Decoded dimensions do not match the asset");
        return this.upload(bitmap, options);
      } finally {
        bitmap.close();
      }
    } finally {
      scratch?.release();
    }
  }
  inspect() {
    let bytes = 0;
    for (const item of this.owned) bytes += item.bytes;
    return { count: this.owned.size, bytes, filters: this.build.size, destroyed: this.destroyed };
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const image of this.owned) image.destroy();
    this.build.clear();
  }
}
