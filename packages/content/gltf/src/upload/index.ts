import { transform } from "@crystal/math";
import type { Batch, Material, MeshData } from "@crystal/renderer";
import { check } from "../check.ts";
import { type EmbeddedImage, prepare, type Source } from "../decode/index.ts";
import { textures as channels } from "../decode/material.ts";
import { type Maps, mapped, type UploadedTexture, uploadImage } from "./materials.ts";
import { type Part, requiredAttributes, uploadMesh } from "./meshes.ts";
import type { LoadOptions, Parsed } from "./options.ts";

async function uploadParts(
  parsed: Parsed,
  options: LoadOptions,
  meshes: Map<MeshData, Part>,
  textures: Map<EmbeddedImage, UploadedTexture>,
  materials: Map<Maps, Material>,
) {
  const batches: Batch[] = [],
    rigid: Batch[] = [];
  const attributes = requiredAttributes(parsed);
  for (const { mesh: data, skin, nodes, material } of parsed.primitives) {
    const { image, pbr, transparent, ...properties } = material;
    const part = meshes.get(data) ?? uploadMesh(options, attributes(data), skin);
    meshes.set(data, part);
    const instances = nodes.map((node) => ({
      model: skin ? transform() : parsed.motion.matrices[node],
      ...properties,
    }));
    const batch: Batch = { mesh: part.mesh, instances, revision: 0 };
    if (transparent) batch.transparent = true;
    if (!skin) rigid.push(batch);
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
  return { batches, rigid };
}

function uploaded(
  motion: Parsed["motion"],
  { batches, rigid }: Awaited<ReturnType<typeof uploadParts>>,
  meshes: Part[],
  images: UploadedTexture[],
  materials: Material[],
) {
  function dirty() {
    for (const part of meshes) part.update?.();
    for (const batch of rigid) batch.revision = (batch.revision ?? 0) + 1;
  }
  return {
    batches,
    animations: motion.animations,
    matrices: motion.matrices,
    nodeNames: motion.nodeNames,
    skins: motion.skins,
    sample(index: number, seconds: number) {
      motion.sample(index, seconds);
      dirty();
    },
    blend(...args: Parameters<typeof motion.blend>) {
      motion.blend(...args);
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
      batches.length = rigid.length = 0;
      motion.destroy();
    },
  };
}

export async function loadGLB(input: Source, options: LoadOptions) {
  const parsed = prepare(input, options, !options.skinning);
  const meshes = new Map<MeshData, Part>();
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
