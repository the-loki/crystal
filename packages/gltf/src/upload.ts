import type { Batch, Mesh, MeshData, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { type EmbeddedImage, type ParseOptions, prepare, type Source } from "./decode.ts";
import { check } from "./document.ts";

export interface LoadOptions extends ParseOptions {
  device: GPUDevice;
  renderer: Pick<Renderer, "createMesh">;
  memory: Memory;
}

async function uploadImage(source: EmbeddedImage, { device, memory }: LoadOptions) {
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
  const lease = memory.reserve("GLB base color", { vram });
  try {
    const texture = device.createTexture({
      size: [bitmap.width, bitmap.height],
      format: "rgba8unorm-srgb",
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
        view: texture.createView(),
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

type Parsed = ReturnType<typeof prepare>;
type UploadedTexture = Awaited<ReturnType<typeof uploadImage>>;

async function uploadParts(
  parsed: Parsed,
  options: LoadOptions,
  meshes: Map<MeshData, Mesh>,
  textures: Map<EmbeddedImage, UploadedTexture>,
) {
  const batches: Batch[] = [];
  for (const { mesh: data, nodes, material } of parsed.primitives) {
    const { image, ...properties } = material;
    const mesh = meshes.get(data) ?? options.renderer.createMesh(data);
    meshes.set(data, mesh);
    const instances = nodes.map((node) => ({ model: parsed.motion.matrices[node], ...properties }));
    const batch: Batch = { mesh, instances, revision: 0 };
    if (image) {
      const texture = textures.get(image) ?? (await uploadImage(image, options));
      textures.set(image, texture);
      batch.albedoMap = texture.view;
    }
    batches.push(batch);
  }
  return batches;
}

function uploaded(
  motion: Parsed["motion"],
  batches: Batch[],
  meshes: Mesh[],
  images: UploadedTexture[],
) {
  function dirty() {
    for (const batch of batches) batch.revision = (batch.revision ?? 0) + 1;
  }
  return {
    batches,
    animations: motion.animations,
    sample(index: number, seconds: number) {
      motion.sample(index, seconds);
      dirty();
    },
    reset() {
      motion.reset();
      dirty();
    },
    destroy() {
      for (const mesh of meshes.splice(0)) mesh.destroy();
      for (const texture of images.splice(0)) texture.destroy();
      batches.length = 0;
      motion.destroy();
    },
  };
}

export async function loadGLB(input: Source, options: LoadOptions) {
  const parsed = prepare(input, options);
  const meshes = new Map<MeshData, Mesh>();
  const textures = new Map<EmbeddedImage, UploadedTexture>();
  try {
    const batches = await uploadParts(parsed, options, meshes, textures);
    return uploaded(parsed.motion, batches, [...meshes.values()], [...textures.values()]);
  } catch (error) {
    for (const mesh of meshes.values()) mesh.destroy();
    for (const texture of textures.values()) texture.destroy();
    parsed.motion.destroy();
    throw error;
  } finally {
    parsed.release();
  }
}

export type LoadedGLB = Awaited<ReturnType<typeof loadGLB>>;
