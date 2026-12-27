import type { MaterialOptions } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { check } from "../check.ts";
import type { EmbeddedImage } from "../decode/index.ts";
import type { ParsedMaterial } from "../decode/material.ts";
import type { LoadOptions } from "./options.ts";

export async function uploadImage(source: EmbeddedImage, { device, memory }: LoadOptions) {
  const { width, height, mimeType, bytes } = source;
  const payload = width * height * 4;
  check(
    Math.max(width, height) <= device.limits.maxTextureDimension2D,
    "image exceeds device limits",
  );
  const scratch = memory.reserve("GLB decode staging", { ram: bytes.length + payload });
  try {
    const blob = new Blob([bytes], { type: mimeType });
    const bitmap = await createImageBitmap(blob, {
      colorSpaceConversion: "none",
      imageOrientation: "none",
      premultiplyAlpha: "none",
    });
    try {
      check(bitmap.width === width && bitmap.height === height, "invalid decoded image size");
      return copyImage(device, memory, bitmap, payload);
    } finally {
      bitmap.close();
    }
  } finally {
    scratch.release();
  }
}

function copyImage(device: GPUDevice, memory: Memory, bitmap: ImageBitmap, vram: number) {
  const lease = memory.reserve("GLB image", { vram });
  try {
    const texture = device.createTexture({
      size: [bitmap.width, bitmap.height],
      format: "rgba8unorm",
      viewFormats: ["rgba8unorm-srgb"],
      usage:
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.RENDER_ATTACHMENT,
    });
    try {
      device.queue.copyExternalImageToTexture({ source: bitmap }, { texture }, [
        bitmap.width,
        bitmap.height,
      ]);
      return {
        linear: texture.createView(),
        color: texture.createView({ format: "rgba8unorm-srgb" }),
        destroy() {
          texture.destroy();
          lease.release(device.queue.onSubmittedWorkDone());
        },
      };
    } catch (error) {
      texture.destroy();
      throw error;
    }
  } catch (error) {
    lease.release();
    throw error;
  }
}

export type UploadedTexture = Awaited<ReturnType<typeof uploadImage>>;

export type Maps = NonNullable<ParsedMaterial["pbr"]>;

export function mapped(
  data: Maps,
  renderer: LoadOptions["renderer"],
  textures: Map<EmbeddedImage, UploadedTexture>,
) {
  check(renderer.createMaterial, "renderer must support PBR materials");
  const { normal, orm, occlusion, emissive, ...factors } = data;
  const settings: MaterialOptions = { ...factors };
  function image(source: EmbeddedImage) {
    const item = textures.get(source);
    check(item, "missing material image");
    return item;
  }
  if (normal) settings.normalMap = image(normal).linear;
  if (orm) settings.ormMap = image(orm).linear;
  if (occlusion && occlusion !== orm) settings.occlusionMap = image(occlusion).linear;
  if (emissive) settings.emissiveMap = image(emissive).color;
  return renderer.createMaterial(settings);
}
