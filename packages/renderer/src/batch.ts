import type { Optional } from "@crystal/core";
import type { Geometry } from "./mesh.ts";
import type { Pipelines } from "./pipeline.ts";
import { type Batch, type Instance, surfaceIds } from "./types.ts";

const instanceFloats = 24;
const instanceSize = instanceFloats * Float32Array.BYTES_PER_ELEMENT;
// Two indexed draw records share one storage binding.
export const drawStride = 5 * Uint32Array.BYTES_PER_ELEMENT;

function bind(device: GPUDevice, layout: GPUBindGroupLayout, buffers: GPUBuffer[]) {
  return device.createBindGroup({
    layout,
    entries: buffers.map((buffer, binding) => ({ binding, resource: { buffer } })),
  });
}

function pack(out: Float32Array, i: number, item: Instance, surface: number) {
  if (item.model.length !== 16) throw RangeError("Expected a 4x4 model matrix");
  const offset = i * instanceFloats;
  out.set(item.model, offset);
  out.set(item.tint ?? [1, 1, 1], offset + 16);
  out[offset + 19] = item.emissive ?? 0;
  out[offset + 20] = item.roughness ?? 0.65;
  out[offset + 21] = item.metallic ?? 0;
  out[offset + 22] = surface;
  for (let j = offset; j < offset + 22; j++) {
    if (!Number.isFinite(out[j])) throw RangeError(`Instance ${i} values must be finite`);
  }
}

export class DrawBatch {
  readonly capacity: number;
  readonly draw: GPUBuffer;
  readonly compute: GPUBindGroup;
  readonly render: GPUBindGroup;
  readonly data: GPUBuffer;
  readonly bounds: GPUBuffer;
  readonly visible: GPUBuffer;
  readonly staging: Float32Array<ArrayBuffer>;
  mesh: Geometry;
  lightmap: Optional<GPUTextureView>;
  albedoMap: Optional<GPUTextureView>;
  count = 0;
  index = 0;
  private source: Optional<Batch>;
  private revision: Optional<number>;
  private surface = 0;

  constructor(
    device: GPUDevice,
    pipelines: Pipelines,
    frame: GPUBuffer,
    mesh: Geometry,
    count: number,
  ) {
    const max = Math.floor(
      Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize) /
        instanceSize,
    );
    if (count > Math.min(max, 64 * device.limits.maxComputeWorkgroupsPerDimension))
      throw RangeError("Too many instances for a single batch");
    this.capacity = Math.min(max, 2 ** Math.ceil(Math.log2(count)));
    this.mesh = mesh;
    const make = (label: string, size: number, usage: number) =>
      device.createBuffer({ label, size, usage });
    const { STORAGE, COPY_DST, COPY_SRC, INDIRECT, UNIFORM } = GPUBufferUsage;
    this.staging = new Float32Array(this.capacity * instanceFloats);
    this.data = make("Instances", this.capacity * instanceSize, STORAGE | COPY_DST);
    this.visible = make("Visible IDs", this.capacity * 8, STORAGE);
    this.bounds = make("Local bounds", 32, UNIFORM | COPY_DST);
    this.draw = make("Indexed draw", drawStride * 2, STORAGE | INDIRECT | COPY_DST | COPY_SRC);
    const shared = [frame, this.data, this.visible];
    this.compute = bind(device, pipelines.cull.getBindGroupLayout(0), [
      ...shared,
      this.draw,
      this.bounds,
    ]);
    this.render = bind(device, pipelines.batch, shared);
  }
  update(queue: GPUQueue, mesh: Geometry, batch: Batch) {
    this.lightmap = batch.lightmap;
    this.albedoMap = batch.albedoMap;
    const surface = surfaceIds[batch.surface ?? "solid"];
    if (!Number.isInteger(surface)) throw Error("Unknown surface");
    const count = batch.instances.length;
    const resized = this.mesh !== mesh || this.count !== count;
    if (
      !resized &&
      surface === this.surface &&
      batch === this.source &&
      batch.revision !== undefined &&
      batch.revision === this.revision
    )
      return 0;
    for (let i = 0; i < count; i++) pack(this.staging, i, batch.instances[i], surface);
    if (resized) {
      const bounds = new Float32Array(mesh.bounds);
      bounds[3] = count;
      queue.writeBuffer(this.bounds, 0, bounds);
      queue.writeBuffer(
        this.draw,
        0,
        new Uint32Array([mesh.count, 0, 0, 0, 0, mesh.count, 0, 0, 0, 0]),
      );
    }
    queue.writeBuffer(this.data, 0, this.staging.buffer, 0, count * instanceSize);
    this.count = count;
    this.mesh = mesh;
    this.revision = batch.revision;
    this.surface = surface;
    this.source = batch;
    return count * instanceSize;
  }
  encode(pass: GPURenderPassEncoder, shadow = false) {
    pass.setVertexBuffer(0, this.mesh.vertex);
    pass.setIndexBuffer(this.mesh.index, "uint32");
    pass.setBindGroup(0, this.render);
    pass.drawIndexedIndirect(this.draw, shadow ? drawStride : 0);
  }
  destroy() {
    for (const buffer of [this.data, this.visible, this.bounds, this.draw]) buffer.destroy();
  }
}

export async function visibility(device: GPUDevice, batches: readonly DrawBatch[], total: number) {
  const counts = new Array<number>(total).fill(0);
  if (!batches.length) return counts;
  const indices = batches.map((batch) => batch.index);
  const encoder = device.createCommandEncoder();
  const buffer = device.createBuffer({
    size: 4 * batches.length,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    for (const [i, batch] of batches.entries())
      encoder.copyBufferToBuffer(batch.draw, 4, buffer, i * 4, 4);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const result = new Uint32Array(buffer.getMappedRange());
    indices.forEach((index, i) => {
      counts[index] = result[i];
    });
    return counts;
  } finally {
    buffer.destroy();
  }
}
