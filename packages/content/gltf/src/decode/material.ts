import type { Vec3 } from "@crystal/renderer";
import { check } from "../check.ts";
import {
  type Document,
  entry,
  numbers,
  object,
  optional,
  type RecordData,
  type Storage,
} from "./document.ts";
import { images } from "./images.ts";

function scalar(value: unknown, fallback: number, label: string) {
  const n = optional(value, fallback);
  check(typeof n === "number" && Number.isFinite(Math.fround(n)), `invalid ${label}`);
  return n;
}

function factor(value: unknown) {
  const v = optional(value, 1);
  check(typeof v === "number" && v >= 0 && v <= 1, "invalid material factor");
  return v;
}

function emitted(m: RecordData): Vec3 {
  const extensions = object(optional(m.extensions, {}), "material extensions");
  const source = extensions.KHR_materials_emissive_strength;
  const extra = object(optional(source, {}), "emissive strength");
  const strength = scalar(extra.emissiveStrength, 1, "emissiveStrength");
  check(strength >= 0, "invalid emissiveStrength");
  check(
    source === undefined || extensions.KHR_materials_unlit === undefined,
    "unlit material with emission strength",
  );
  const [r, g, b] = numbers(optional(m.emissiveFactor, [0, 0, 0]), 3, "emissiveFactor").map(factor);
  return [strength * r, strength * g, strength * b];
}

function clearcoat(m: RecordData) {
  const extensions = object(optional(m.extensions, {}), "material extensions");
  const coat = object(optional(extensions.KHR_materials_clearcoat, {}), "clearcoat");
  for (const key of ["clearcoatTexture", "clearcoatRoughnessTexture", "clearcoatNormalTexture"])
    check(coat[key] === undefined, "clearcoat textures not supported");
  return {
    coat: factor(optional(coat.clearcoatFactor, 0)),
    coatRoughness: factor(optional(coat.clearcoatRoughnessFactor, 0)),
  };
}

function maps(m: RecordData, p: RecordData, image: ReturnType<typeof images>, opacity: number) {
  const mode = optional(m.alphaMode, "OPAQUE");
  check(mode === "OPAQUE" || mode === "MASK" || mode === "BLEND", "unknown alphaMode");
  const alphaCutoff = scalar(m.alphaCutoff, 0.5, "alphaCutoff");
  check(alphaCutoff >= 0, "invalid alphaCutoff");
  const normal = image(m.normalTexture);
  const orm = image(p.metallicRoughnessTexture);
  const occlusion = image(m.occlusionTexture);
  const emissive = image(m.emissiveTexture);
  const emission = emitted(m);
  const layer = clearcoat(m);
  if (
    !normal &&
    !orm &&
    !occlusion &&
    !emissive &&
    !emission.some(Boolean) &&
    !layer.coat &&
    mode === "OPAQUE"
  )
    return;
  const normalScale = normal
    ? scalar(object(m.normalTexture, "normal").scale, 1, "normal scale")
    : 1;
  const occlusionStrength = occlusion
    ? factor(object(m.occlusionTexture, "occlusion").strength)
    : 0;
  return {
    normal,
    normalScale,
    orm,
    occlusion,
    occlusionStrength,
    emissive,
    emission,
    opacity,
    ...layer,
    ...(mode === "MASK" ? { alphaCutoff } : {}),
  };
}

function material(m: RecordData, image: ReturnType<typeof images>) {
  const p = object(optional(m.pbrMetallicRoughness, {}), "pbrMetallicRoughness");
  const [r, g, b, opacity] = numbers(
    optional(p.baseColorFactor, [1, 1, 1, 1]),
    4,
    "baseColorFactor",
  ).map(factor);
  const tint: Vec3 = [r, g, b];
  const roughness = factor(p.roughnessFactor);
  const metallic = factor(p.metallicFactor);
  const pbr = maps(m, p, image, opacity);
  return {
    tint,
    roughness,
    metallic,
    image: image(p.baseColorTexture),
    pbr,
    ...(m.alphaMode === "BLEND" ? { transparent: true } : {}),
  };
}

export type ParsedMaterial = ReturnType<typeof material>;

export function textures({ image, pbr }: ParsedMaterial) {
  return [image, pbr?.normal, pbr?.orm, pbr?.occlusion, pbr?.emissive];
}

export function materialCache(doc: Document, storage: Storage) {
  const image = images(doc, storage);
  const cache = new Map<unknown, ParsedMaterial>();
  return (id: unknown) => {
    const found = cache.get(id);
    if (found) return found;
    const data = material(id === undefined ? {} : entry(doc.root.materials, id, "material"), image);
    cache.set(id, data);
    return data;
  };
}
