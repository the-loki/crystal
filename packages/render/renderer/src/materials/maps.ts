import type { Optional } from "@crystal/core";
import type { Allocation } from "../allocation.ts";
import type { IndirectLight, Irradiance, LightPass, Material, SunFilter } from "../types.ts";
import { MappedMaterial } from "./material.ts";

type Groups = WeakMap<GPUTextureView, WeakMap<GPUTextureView, GPUBindGroup>>;
type Maps = MappedMaterial["bindings"];

function textureSlot(binding: number): GPUBindGroupLayoutEntry {
  return { binding, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: "float" } };
}

function extended(maps: Maps, white: GPUTextureView, sampler: GPUSampler): GPUBindGroupEntry[] {
  const { normalMap, ormMap, occlusionMap, emissiveMap, maskMap, controls } = maps;
  return [
    { binding: 8, resource: normalMap ?? white },
    { binding: 9, resource: ormMap ?? white },
    { binding: 10, resource: occlusionMap ?? white },
    { binding: 11, resource: emissiveMap ?? white },
    { binding: 12, resource: maskMap ?? white },
    { binding: 13, resource: { buffer: controls } },
    { binding: 14, resource: maps.sampler ?? sampler },
  ];
}

function defaults(device: GPUDevice, allocation: Allocation) {
  const sampler = device.createSampler({
    minFilter: "linear",
    magFilter: "linear",
    mipmapFilter: "linear",
  });
  const texture = allocation.texture({
    label: "No baked light",
    size: [1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING,
  });
  const blank = texture.createView();
  const neutral = allocation.texture({
    label: "Neutral albedo",
    size: [1, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture({ texture: neutral }, new Uint8Array([255, 255, 255, 255]), {}, [1, 1]);
  const white = neutral.createView();
  return { blank, white, sampler };
}

export function lightmaps(
  device: GPUDevice,
  allocation: Allocation,
  lights?: LightPass,
  indirect?: IndirectLight,
  irradiance?: Irradiance,
  sunFilter?: SunFilter,
) {
  const entries: GPUBindGroupLayoutEntry[] = [
    textureSlot(0),
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
    textureSlot(2),
    ...(lights?.layout ?? []),
    ...(indirect?.layout ?? []),
    ...(irradiance?.layout ?? []),
    ...(sunFilter?.layout ?? []),
  ];
  const layout = device.createBindGroupLayout({ entries });
  let detailed: Optional<GPUBindGroupLayout>;
  function pbrLayout() {
    detailed ??= device.createBindGroupLayout({
      entries: [
        ...entries,
        ...[8, 9, 10, 11, 12].map(textureSlot),
        { binding: 13, visibility: GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
        { binding: 14, visibility: GPUShaderStage.FRAGMENT, sampler: { type: "filtering" } },
      ],
    });
    return detailed;
  }
  const { blank, white, sampler } = defaults(device, allocation);
  let plain: Groups = new WeakMap();

  let pbr: Optional<WeakMap<Maps, Groups>>;
  function mapped(key: Maps) {
    pbr ??= new WeakMap();
    let cache = pbr.get(key);
    if (!cache) {
      cache = new WeakMap();
      pbr.set(key, cache);
    }
    return cache;
  }
  let extras: readonly GPUBindGroupEntry[] = [];
  function update(entries: readonly GPUBindGroupEntry[]) {
    if (extras === entries) return;
    extras = entries;
    plain = new WeakMap();
    pbr = undefined;
  }
  let bounced: readonly GPUBindGroupEntry[] = [];
  function prepare() {
    irradiance?.check?.();
    sunFilter?.check?.();
    if (!indirect) return;
    const bindings = indirect.bindings();
    if (bindings === bounced) return;
    bounced = bindings;
    plain = new WeakMap();
    pbr = undefined;
  }
  function get(view = blank, albedo = white, material?: Material) {
    const key = material instanceof MappedMaterial ? material.bindings : undefined;
    const maps = key ? mapped(key) : plain;
    let cache = maps.get(view);
    if (!cache) {
      cache = new WeakMap();
      maps.set(view, cache);
    }
    let group = cache.get(albedo);
    if (!group) {
      group = device.createBindGroup({
        layout: key ? pbrLayout() : layout,
        entries: [
          { binding: 0, resource: view },
          { binding: 1, resource: sampler },
          { binding: 2, resource: albedo },
          ...extras,
          ...bounced,
          ...(irradiance?.entries ?? []),
          ...(sunFilter?.entries ?? []),
          ...(key ? extended(key, white, sampler) : []),
        ],
      });
      cache.set(view, group);
    }
    return group;
  }
  return { get, layout, update, prepare, pbrLayout };
}
