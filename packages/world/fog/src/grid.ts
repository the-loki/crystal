/// <reference lib="es2025.float16" />
import type { Optional } from "@crystal/core";
import { timedPass } from "@crystal/graph";
import type { ScreenInputs } from "@crystal/renderer";
import { type Memory, textureBytes } from "@crystal/resources";
import { integrate } from "./integrate.ts";
import { type dimensions, regionBytes } from "./regions.ts";

export type Dimensions = ReturnType<typeof dimensions>;
export type Grid = ReturnType<typeof allocate>;

export function allocate(device: GPUDevice, memory: Optional<Memory>, size: Dimensions) {
  const bytes = textureBytes({ ...size, format: "rgba16float", dimension: "3d" });
  const ticket = memory?.reserve("Volumetric scattering and regions", {
    ram: regionBytes,
    vram: bytes + regionBytes,
  });
  let texture: Optional<GPUTexture>;
  let storage: Optional<GPUBuffer>;
  function destroy() {
    texture?.destroy();
    storage?.destroy();
    ticket?.release(texture || storage ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    const data = new Float32Array(regionBytes / 4);
    const field = device.createTexture({
      label: "Fog scattering and transmission",
      dimension: "3d",
      format: "rgba16float",
      size,
      usage:
        GPUTextureUsage.STORAGE_BINDING |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    });
    texture = field;
    const regions = device.createBuffer({
      label: "Fog regions",
      size: regionBytes,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    storage = regions;
    const view = field.createView();
    const filter = device.createSampler({ minFilter: "linear", magFilter: "linear" });
    const composite = [
      { binding: 2, resource: view },
      { binding: 3, resource: filter },
    ];
    return { size, view, field, regions, data, composite, bytes, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}

type Illumination = Pick<ScreenInputs, "lights" | "shadow" | "sunFilter">;
export function kernel(device: GPUDevice, params: GPUBuffer, sources: Illumination) {
  const key = [sources.lights?.wgsl, sources.shadow?.wgsl, sources.sunFilter?.wgsl];
  const label = "Volumetric scattering";
  const module = device.createShaderModule({ label, code: integrate(sources) });
  const pipeline = device.createComputePipeline({ label, layout: "auto", compute: { module } });
  const matches = (other: Illumination) =>
    key[0] === other.lights?.wgsl &&
    key[1] === other.shadow?.wgsl &&
    key[2] === other.sunFilter?.wgsl;
  type Entries = readonly GPUBindGroupEntry[];
  let binding: Optional<{
    grid: Grid;
    lights: Optional<Entries>;
    filter: Optional<Entries>;
    group: GPUBindGroup;
  }>;
  let sun: Optional<{ entries: Entries; group: GPUBindGroup }>;
  function record(
    encoder: GPUCommandEncoder,
    grid: Grid,
    length: number,
    { lights, shadow, sunFilter }: Illumination,
  ) {
    const { width, height } = grid.size;
    if (length > 0) device.queue.writeBuffer(grid.regions, 0, grid.data, 0, length);
    if (
      binding?.grid !== grid ||
      binding.lights !== lights?.entries ||
      binding.filter !== sunFilter?.entries
    ) {
      const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: params } },
          { binding: 1, resource: grid.view },
          { binding: 2, resource: { buffer: grid.regions } },
          ...(lights?.entries ?? []),
          ...(sunFilter?.entries ?? []),
        ],
      });
      binding = { grid, lights: lights?.entries, filter: sunFilter?.entries, group };
    }
    if (shadow && sun?.entries !== shadow.entries)
      sun = {
        entries: shadow.entries,
        group: device.createBindGroup({
          layout: pipeline.getBindGroupLayout(1),
          entries: [...shadow.entries],
        }),
      };
    const pass = encoder.beginComputePass(timedPass(encoder, { label }));
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, binding.group);
    if (sun) pass.setBindGroup(1, sun.group);
    pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    pass.end();
  }
  return { matches, record };
}

export async function sample(
  device: GPUDevice,
  memory: Optional<Memory>,
  field: GPUTexture,
  x: number,
  y: number,
  z: number,
) {
  if (
    ![x, y, z].every((v) => Number.isInteger(v) && v >= 0) ||
    x >= field.width ||
    y >= field.height ||
    z >= field.depthOrArrayLayers
  )
    throw RangeError("Fog sample outside grid");
  const ticket = memory?.reserve("Fog sample", { ram: 8, vram: 8 });
  let result: Optional<GPUBuffer>;
  try {
    result = device.createBuffer({
      size: 8,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer(
      { texture: field, origin: { x, y, z } },
      { buffer: result },
      [1, 1, 1],
    );
    device.queue.submit([encoder.finish()]);
    await result.mapAsync(GPUMapMode.READ);
    const [r, g, b, transmittance] = new Float16Array(result.getMappedRange());
    return { x, y, z, scattering: [r, g, b] as const, transmittance };
  } finally {
    result?.destroy();
    ticket?.release(result ? device.queue.onSubmittedWorkDone() : undefined);
  }
}
