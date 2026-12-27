import type { Optional } from "@crystal/core";
import type { Memory, Reservation } from "@crystal/resources";
import { Allocation } from "../allocation.ts";
import type { Pipelines } from "../pipeline.ts";
import { type Batch, type Instance, surfaceIds } from "../types.ts";
import { groupSize, orderedCamera } from "../visibility/ordered.ts";
import { type Drawable, type IndirectDraw, indirect } from "./indirect.ts";

const instanceFloats = 24;
const instanceSize = instanceFloats * Float32Array.BYTES_PER_ELEMENT;
// Two indexed draw records share one storage binding.
export const drawStride = 5 * Uint32Array.BYTES_PER_ELEMENT;

function bind(device: GPUDevice, layout: GPUBindGroupLayout, buffers: Optional<GPUBuffer>[]) {
  return device.createBindGroup({
    layout,
    entries: buffers.flatMap((buffer, binding) =>
      buffer ? [{ binding, resource: { buffer } }] : [],
    ),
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
  out[offset + 23] = item.parameter ?? 0;
  for (let j = offset; j < offset + instanceFloats; j++) {
    if (!Number.isFinite(out[j])) throw RangeError(`Instance ${i} values must be finite`);
  }
}

export class DrawBatch {
  readonly capacity: number;
  readonly draw: GPUBuffer;
  readonly compute: GPUBindGroup;
  readonly render: GPUBindGroup;
  readonly stream: Optional<IndirectDraw>;
  readonly surfaces: ReturnType<Pipelines["surfaces"]>;
  readonly data: GPUBuffer;
  readonly bounds: GPUBuffer;
  readonly visible: GPUBuffer;
  readonly previous: Optional<GPUBuffer>;
  historyMatches = false;
  occluder = false;
  private readonly memory: Optional<Memory>;
  private readonly allocation: Allocation;
  private staging: Optional<Float32Array<ArrayBuffer>>;
  private scratch: Optional<Reservation>;
  private quiet = 0;
  mesh: Drawable;
  count = 0;
  index = 0;
  private source: Optional<WeakRef<Batch>>;
  private revision: Optional<number>;
  private surface = 0;
  private meshRevision = 0;
  private visibility = 0;
  get cullGroups() {
    return Math.ceil(this.count / (this.visibility === orderedCamera ? groupSize : 64));
  }
  get needsExpansion() {
    return this.visibility === orderedCamera && this.count > groupSize;
  }

  constructor(
    device: GPUDevice,
    pipelines: Pipelines,
    frame: GPUBuffer,
    mesh: Drawable,
    count: number,
    memory?: Memory,
  ) {
    const max = Math.floor(
      Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize) /
        instanceSize,
    );
    if (count > Math.min(max, 64 * device.limits.maxComputeWorkgroupsPerDimension))
      throw RangeError("Too many instances for a single batch");
    this.capacity = Math.min(max, 2 ** Math.ceil(Math.log2(count)));
    this.mesh = mesh;
    this.memory = memory;
    const commands = drawStride * 2 + (pipelines.occlusion ? 4 : 0);
    this.allocation = new Allocation(
      device,
      memory,
      "Draw instances, visible IDs, bounds and indirect arguments",
      {
        vram: this.capacity * (instanceSize + 8 + (pipelines.motion ? 64 : 0)) + 32 + commands,
      },
    );
    const make = (label: string, size: number, usage: number) =>
      this.allocation.buffer({ label, size, usage });
    try {
      const { STORAGE, COPY_DST, COPY_SRC, INDIRECT, UNIFORM } = GPUBufferUsage;
      this.data = make("Instances", this.capacity * instanceSize, STORAGE | COPY_DST);
      this.visible = make("Visible IDs", this.capacity * 8, STORAGE);
      this.bounds = make("Local bounds", 32, UNIFORM | COPY_DST);
      this.draw = make("Indexed draw", commands, STORAGE | INDIRECT | COPY_DST | COPY_SRC);
      const shared = [frame, this.data, this.visible];
      this.compute = bind(device, pipelines.cull.getBindGroupLayout(0), [
        ...shared,
        this.draw,
        this.bounds,
      ]);
      if (pipelines.motion) {
        this.previous = make("Previous transforms", this.capacity * 64, STORAGE | COPY_DST);
      }
      this.surfaces = pipelines.surfaces(indirect(mesh) ? mesh.pull : undefined);
      if (indirect(mesh)) {
        this.stream = mesh.bind({
          device,
          ...(memory ? { memory } : {}),
          capacity: this.capacity,
          shadowSize: pipelines.shadowSize,
          frame,
          instances: this.data,
          visible: this.visible,
          draw: this.draw,
        });
        this.render = bind(device, this.surfaces.batch, [
          frame,
          this.data,
          this.stream.records,
          this.previous,
          this.stream.heap,
        ]);
      } else {
        this.render = bind(device, this.surfaces.batch, [...shared, this.previous]);
      }
    } catch (error) {
      this.stream?.destroy();
      this.allocation.destroy();
      throw error;
    }
  }

  shrink(count: number) {
    this.quiet = count <= this.capacity / 4 ? this.quiet + 1 : 0;
    if (this.quiet < 30) return false;
    this.quiet = 0;
    return true;
  }

  private releaseStaging() {
    this.staging = undefined;
    this.scratch?.release();
    this.scratch = undefined;
  }

  private upload(queue: GPUQueue, batch: Batch, surface: number) {
    const count = batch.instances.length;
    if (!this.staging || this.staging.length < count * instanceFloats) {
      this.releaseStaging();
      this.scratch = this.memory?.reserve("Instance upload", { ram: count * instanceSize });
      try {
        this.staging = new Float32Array(count * instanceFloats);
      } catch (error) {
        this.releaseStaging();
        throw error;
      }
    }
    try {
      for (let i = 0; i < count; i++) pack(this.staging, i, batch.instances[i], surface);
      queue.writeBuffer(this.data, 0, this.staging.buffer, 0, count * instanceSize);
    } finally {
      if (batch.revision !== undefined) this.releaseStaging();
    }
  }
  update(queue: GPUQueue, mesh: Drawable, batch: Batch) {
    const surface = surfaceIds[batch.surface ?? "solid"];
    if (!Number.isInteger(surface)) throw Error("Unknown surface");
    const count = batch.instances.length;
    const resized = this.mesh !== mesh || this.count !== count;
    const reuse =
      !resized &&
      surface === this.surface &&
      batch.revision !== undefined &&
      batch === this.source?.deref() &&
      batch.revision === this.revision;
    if (!reuse) {
      this.historyMatches = false;
      this.upload(queue, batch, surface);
    }
    const visibility = batch.shadowOnly
      ? 1
      : batch.transparent && count > 1
        ? orderedCamera
        : batch.castShadow === false || batch.transparent
          ? -1
          : 0;
    if (resized || mesh.revision !== this.meshRevision || visibility !== this.visibility) {
      const bounds = new Float32Array(mesh.bounds);
      bounds[3] = count;
      bounds[7] = visibility;
      this.visibility = visibility;
      queue.writeBuffer(this.bounds, 0, bounds);
      this.meshRevision = mesh.revision;
      this.historyMatches = false;
    }
    if (reuse) return 0;
    if (resized) {
      const indices = indirect(mesh) ? 0 : mesh.count;
      queue.writeBuffer(this.draw, 0, new Uint32Array([indices, 0, 0, 0, 0, indices, 0, 0, 0, 0]));
    }
    this.count = count;
    this.mesh = mesh;
    this.revision = batch.revision;
    this.surface = surface;
    this.source = batch.revision === undefined ? undefined : new WeakRef(batch);
    return count * instanceSize;
  }
  encode(pass: GPURenderPassEncoder, shadow = false) {
    if (indirect(this.mesh)) {
      if (!this.stream) throw Error("Missing indirect draw");
      pass.setBindGroup(0, this.render);
      pass.drawIndirect(this.stream.args, shadow ? 16 : 0);
      return;
    }
    pass.setVertexBuffer(0, this.mesh.vertex);
    if (this.mesh.extra) pass.setVertexBuffer(1, this.mesh.extra);
    pass.setIndexBuffer(this.mesh.index, "uint32");
    pass.setBindGroup(0, this.render);
    pass.drawIndexedIndirect(this.draw, shadow ? drawStride : 0);
  }
  destroy() {
    this.stream?.destroy();
    this.releaseStaging();
    this.allocation.destroy();
  }
}

export async function visibility(
  device: GPUDevice,
  batches: readonly DrawBatch[],
  total: number,
  occlusion: boolean,
  memory?: Memory,
) {
  const visibleByBatch = new Array<number>(total).fill(0);
  const occludedByBatch = new Array<number>(total).fill(0);
  const counts = { visibleByBatch, occludedByBatch };
  if (!batches.length) return counts;
  const indices = batches.map((batch) => batch.index);
  const encoder = device.createCommandEncoder();
  const stride = occlusion ? 8 : 4;
  const size = stride * batches.length;
  const allocation = new Allocation(device, memory, "Visibility readback", {
    ram: size,
    vram: size,
  });
  try {
    const buffer = allocation.buffer({
      size,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    for (const [i, batch] of batches.entries()) {
      encoder.copyBufferToBuffer(batch.draw, 4, buffer, i * stride, 4);
      if (occlusion)
        encoder.copyBufferToBuffer(batch.draw, drawStride * 2, buffer, i * stride + 4, 4);
    }
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const result = new Uint32Array(buffer.getMappedRange());
    indices.forEach((index, i) => {
      const offset = (i * stride) / 4;
      visibleByBatch[index] = result[offset];
      if (occlusion) occludedByBatch[index] = result[offset + 1];
    });
    return counts;
  } finally {
    allocation.destroy();
  }
}
