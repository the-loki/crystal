import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import { Allocation } from "./allocation.ts";
import type { Mesh, MeshData } from "./types.ts";

const stride = 12;

function bounds(data: MeshData) {
  const { vertices, indices } = data;
  if (!vertices.length || vertices.length % stride || !indices.length || indices.length % 3)
    throw RangeError("Expected a triangle mesh with 12 floats per vertex");
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices.length; i++) {
    const value = vertices[i];
    if (!Number.isFinite(value)) throw RangeError("Mesh vertices must be finite");
    const axis = i % stride;
    if (axis > 2) continue;
    min[axis] = Math.min(min[axis], value);
    max[axis] = Math.max(max[axis], value);
  }
  if (indices.some((i) => i >= vertices.length / stride)) throw RangeError("Invalid mesh index");
  const center = min.map((low, i) => (low + max[i]) / 2);
  const extent = min.map((low, i) => (max[i] - low) / 2);
  return [...center, 0, ...extent, 0];
}

function upload(
  allocation: Allocation,
  source: Float32Array | Uint32Array,
  usage: GPUBufferUsageFlags,
) {
  const buffer = allocation.buffer({
    label: "Mesh data",
    size: source.byteLength,
    usage,
    mappedAtCreation: true,
  });
  new Uint8Array(buffer.getMappedRange()).set(
    new Uint8Array(source.buffer, source.byteOffset, source.byteLength),
  );
  buffer.unmap();
  return buffer;
}

export class Geometry implements Mesh {
  readonly vertex: GPUBuffer;
  readonly index: GPUBuffer;
  readonly count: number;
  readonly bounds: number[];
  private readonly device: GPUDevice;
  private owner: Optional<Set<Geometry>>;
  private readonly allocation: Allocation;

  constructor(device: GPUDevice, data: MeshData, owner: Set<Geometry>, memory?: Memory) {
    if (Math.max(data.vertices.byteLength, data.indices.byteLength) > device.limits.maxBufferSize)
      throw RangeError("Mesh exceeds device buffer limits");
    this.device = device;
    this.bounds = bounds(data);
    this.allocation = new Allocation(device, memory, "Mesh vertices and indices", {
      vram: data.vertices.byteLength + data.indices.byteLength,
    });
    try {
      this.vertex = upload(this.allocation, data.vertices, GPUBufferUsage.VERTEX);
      this.index = upload(this.allocation, data.indices, GPUBufferUsage.INDEX);
    } catch (error) {
      this.allocation.destroy();
      throw error;
    }
    this.count = data.indices.length;
    this.owner = owner;
    owner.add(this);
  }
  usableOn(device: GPUDevice) {
    return this.device === device && this.owner?.has(this);
  }
  destroy() {
    if (!this.owner?.delete(this)) return;
    this.owner = undefined;
    this.allocation.destroy();
  }
}
