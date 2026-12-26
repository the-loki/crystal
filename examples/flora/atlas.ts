import { type Memory, textureBytes } from "@crystal/resources";
import { paint } from "./paint.ts";

const width = 1024;
const mipLevelCount = 6;
const format = "rgba8unorm";
const bytes = textureBytes({ width, height: width, format, mipLevelCount });

// Reduce color with alpha weighting so empty pixels do not turn needles black.
function downsample(src: Uint8Array, size: number) {
  const out = new Uint8Array(size * size);
  let i = 0;
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const a = (y * size + x) * 4,
        b = a + 4,
        c = a + size * 4,
        d = c + 4;
      const w = src[a + 3] + src[b + 3] + src[c + 3] + src[d + 3];
      if (w) {
        for (let j = 0; j < 3; j++)
          out[i + j] = Math.round(
            (src[a + j] * src[a + 3] +
              src[b + j] * src[b + 3] +
              src[c + j] * src[c + 3] +
              src[d + j] * src[d + 3]) /
              w,
          );
        out[i + 3] = Math.min(255, Math.round(w * 0.277));
      }
      i += 4;
    }
  }
  return out;
}

function upload(device: GPUDevice, texture: GPUTexture, memory?: Memory) {
  const ram = memory?.reserve("Painted plant texture", { ram: width * width * 8 });
  try {
    let pixels = paint(width);
    for (let mipLevel = 0; mipLevel < mipLevelCount; mipLevel++) {
      const n = width >> mipLevel;
      device.queue.writeTexture({ texture, mipLevel }, pixels, { bytesPerRow: n * 4 }, [n, n]);
      if (mipLevel + 1 < mipLevelCount) pixels = downsample(pixels, n);
    }
  } finally {
    ram?.release();
  }
}

export function atlas(device: GPUDevice, memory?: Memory) {
  const charge = memory?.reserve("Leaf atlas", { vram: bytes });
  try {
    const texture = device.createTexture({
      label: "Plant cutout atlas",
      format,
      mipLevelCount,
      size: [width, width],
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    function destroy() {
      texture.destroy();
      charge?.release(device.queue.onSubmittedWorkDone());
    }
    try {
      upload(device, texture, memory);
      const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
        maxAnisotropy: 4,
      });
      return { bytes, sampler, view: texture.createView(), destroy };
    } catch (error) {
      destroy();
      throw error;
    }
  } catch (error) {
    charge?.release();
    throw error;
  }
}
