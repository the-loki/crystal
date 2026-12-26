import type { Optional } from "@crystal/core";
import { PageTable, type PageWrite, pageAt } from "@crystal/pages";
import type { Batch, ShadowFrame } from "@crystal/renderer";
import { type Memory, textureBytes } from "@crystal/resources";
import type { ShadowOptions } from "./index.ts";
import { gatherReceivers, receiverBytes } from "./receivers.ts";
import { guard, screenShader } from "./shader.ts";

function casterBindings(device: GPUDevice, buffer: GPUBuffer) {
  const casterLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 4,
        visibility: GPUShaderStage.VERTEX,
        buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 16 },
      },
    ],
  });
  const caster = device.createBindGroup({
    layout: casterLayout,
    entries: [{ binding: 4, resource: { buffer, size: 16 } }],
  });
  return { casterLayout, caster };
}

function receiverBindings(
  device: GPUDevice,
  texture: GPUTexture,
  table: PageTable,
  feedback: boolean,
) {
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility, texture: { sampleType: "depth", viewDimension: "2d-array" } },
      { binding: 2, visibility, buffer: { type: "read-only-storage" } },
      ...(feedback ? [{ binding: 3, visibility, buffer: { type: "storage" as const } }] : []),
    ],
  });
  const sampler = device.createSampler({
    compare: "greater-equal",
    minFilter: "linear",
    magFilter: "linear",
  });
  const pages = { binding: 0, resource: texture.createView({ dimension: "2d-array" }) };
  const lookup = { binding: 2, resource: { buffer: table.table } };
  const entries = [pages, { binding: 1, resource: sampler }, lookup];
  const group = device.createBindGroup({
    layout,
    entries: [
      pages,
      lookup,
      ...(feedback ? [{ binding: 3, resource: { buffer: table.feedback } }] : []),
    ],
  });
  return { layout, group, entries };
}

export function gpu(device: GPUDevice, options: Required<ShadowOptions>, memory?: Memory) {
  const { pageSize, capacity, maxLevel } = options;
  const width = pageSize + 2 * guard;
  const stride = device.limits.minUniformBufferOffsetAlignment;
  const bytes = stride * capacity;
  if (
    width > device.limits.maxTextureDimension2D ||
    capacity > device.limits.maxTextureArrayLayers ||
    bytes > device.limits.maxBufferSize
  )
    throw RangeError("Shadow pool exceeds device limits");
  const format = "depth32float";
  const depth = textureBytes({ format, width, height: width, depthOrArrayLayers: capacity });
  const extra = options.feedback === "depth" ? receiverBytes : 0;
  const ticket = memory?.reserve("Virtual shadow depth and tile projection", {
    vram: depth + bytes + extra,
    ram: extra,
  });
  let demand: Optional<ReturnType<typeof gatherReceivers>>;
  let pages: Optional<PageTable>;
  let texture: Optional<GPUTexture>;
  let buffer: Optional<GPUBuffer>;
  function destroy() {
    demand?.destroy();
    pages?.destroy();
    texture?.destroy();
    buffer?.destroy();
    ticket?.release(texture || buffer ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    const table = new PageTable(device, {
      maxLevel,
      capacity,
      label: "Shadow pages",
      ...(memory ? { memory } : {}),
    });
    pages = table;
    if (extra) demand = gatherReceivers(device, maxLevel, table.feedback);
    texture = device.createTexture({
      label: "Virtual sun depth",
      size: [width, width, capacity],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const projections = device.createBuffer({
      label: "Tile projections",
      size: bytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    buffer = projections;
    const { casterLayout, caster } = casterBindings(device, projections);
    const sample = receiverBindings(device, texture, table, options.feedback === "fragment");
    const layers: GPUTextureView[] = [];
    for (let slot = 0; slot < capacity; slot++) {
      layers.push(
        texture.createView({ dimension: "2d", baseArrayLayer: slot, arrayLayerCount: 1 }),
      );
    }
    const scale = pageSize / width;
    function render(
      { id, slot }: PageWrite,
      frame: ShadowFrame,
      include: (batch: Batch) => boolean,
    ) {
      const { x, y, level } = pageAt(id);
      const side = 2 ** level;
      const offset = slot * stride;
      device.queue.writeBuffer(
        projections,
        offset,
        new Float32Array([side * scale, (side - 2 * x - 1) * scale, (1 + 2 * y - side) * scale, 0]),
      );
      frame.draw(layers[slot], caster, offset, include);
    }
    return {
      ...(demand && { receivers: demand.receivers }),
      vram: depth + bytes + extra + table.table.size + 3 * table.feedback.size,
      layout: sample.layout,
      group: sample.group,
      screen: { wgsl: screenShader(pageSize, maxLevel), entries: sample.entries },
      casterLayout,
      render,
      table,
      destroy,
    };
  } catch (error) {
    destroy();
    throw error;
  }
}
