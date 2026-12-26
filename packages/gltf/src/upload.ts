import type { Batch, Material, MaterialOptions, Mesh, MeshData, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import { type EmbeddedImage, type ParseOptions, prepare, type Source } from "./decode.ts";
import { check } from "./document.ts";
import { textures as channels, type ParsedMaterial } from "./material.ts";

export interface LoadOptions extends ParseOptions {
  device: GPUDevice;
  renderer: Pick<Renderer, "createMesh"> & Partial<Pick<Renderer, "createMaterial">>;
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

type Parsed = ReturnType<typeof prepare>;
type UploadedTexture = Awaited<ReturnType<typeof uploadImage>>;

type Maps = NonNullable<ParsedMaterial["pbr"]>;

function mapped(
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

function requiredAttributes({ primitives }: Parsed) {
  const used = new Set<MeshData>();
  for (const {
    mesh,
    material: { pbr },
  } of primitives) {
    if (
      pbr &&
      ((mesh.tangents && pbr.normal) || (mesh.vertexAlpha && pbr.alphaCutoff !== undefined))
    )
      used.add(mesh);
  }
  return (data: MeshData) =>
    used.has(data) ? data : { vertices: data.vertices, indices: data.indices };
}

async function uploadParts(
  parsed: Parsed,
  options: LoadOptions,
  meshes: Map<MeshData, Mesh>,
  textures: Map<EmbeddedImage, UploadedTexture>,
  materials: Map<Maps, Material>,
) {
  const batches: Batch[] = [];
  const attributes = requiredAttributes(parsed);
  for (const { mesh: data, nodes, material } of parsed.primitives) {
    const { image, pbr, ...properties } = material;
    const mesh = meshes.get(data) ?? options.renderer.createMesh(attributes(data));
    meshes.set(data, mesh);
    const instances = nodes.map((node) => ({ model: parsed.motion.matrices[node], ...properties }));
    const batch: Batch = { mesh, instances, revision: 0 };
    for (const source of channels(material)) {
      if (source && !textures.has(source)) textures.set(source, await uploadImage(source, options));
    }
    if (image) {
      const texture = textures.get(image);
      check(texture, "missing base color image");
      batch.albedoMap = texture.color;
    }
    if (pbr) {
      batch.pbr = materials.get(pbr) ?? mapped(pbr, options.renderer, textures);
      materials.set(pbr, batch.pbr);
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
  materials: Material[],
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
      for (const m of materials.splice(0)) m.destroy();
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
  const materials = new Map<Maps, Material>();
  try {
    const batches = await uploadParts(parsed, options, meshes, textures, materials);
    return uploaded(
      parsed.motion,
      batches,
      [...meshes.values()],
      [...textures.values()],
      [...materials.values()],
    );
  } catch (error) {
    for (const mesh of meshes.values()) mesh.destroy();
    for (const m of materials.values()) m.destroy();
    for (const texture of textures.values()) texture.destroy();
    parsed.motion.destroy();
    throw error;
  } finally {
    parsed.release();
  }
}

export type LoadedGLB = Awaited<ReturnType<typeof loadGLB>>;
