import type { Optional } from "@crystal/core";
import { type Memory, textureBytes } from "@crystal/resources";

interface Target {
  width: number;
  height: number;
  format: GPUTextureFormat;
  label: string;
  viewFormats?: GPUTextureFormat[];
  readable?: boolean;
}

export function targets(
  device: GPUDevice,
  memory: Optional<Memory>,
  label: string,
  items: Target[],
) {
  const textures: GPUTexture[] = [];
  const vram = items.reduce((bytes, item) => bytes + textureBytes(item), 0);
  const reservation = vram ? memory?.reserve(label, { vram }) : undefined;
  function destroy() {
    for (const texture of textures) texture.destroy();
    reservation?.release(textures.length ? device.queue.onSubmittedWorkDone() : undefined);
    textures.length = 0;
  }
  try {
    for (const { width, height, readable, ...texture } of items)
      textures.push(
        device.createTexture({
          ...texture,
          size: [width, height],
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT |
            (readable ? GPUTextureUsage.COPY_SRC : 0),
        }),
      );
    return { textures, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
