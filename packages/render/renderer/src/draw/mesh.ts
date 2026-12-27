import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import { Allocation } from "../allocation.ts";
import type { DynamicMesh, Mesh, MeshData, Vec3 } from "../types.ts";

const stride = 12;

function bounds(vertices: Float32Array) {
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
  return box(min, max);
}

function box(min: readonly number[], max: readonly number[]) {
  const center = min.map((low, i) => (low + max[i]) / 2);
  const extent = min.map((low, i) => (max[i] - low) / 2);
  return [...center, 0, ...extent, 0];
}

function checkTangents(tangents: Optional<Float32Array>, count: number) {
  if (
    tangents &&
    (tangents.length !== count * 4 ||
      tangents.some((n, i) => !Number.isFinite(n) || (i % 4 === 3 && Math.abs(n) !== 1)))
  )
    throw RangeError("Expected a finite tangent with handedness per vertex");
}

function extraBytes({ vertices, tangents, vertexAlpha }: MeshData) {
  const count = vertices.length / stride;
  checkTangents(tangents, count);
  if (vertexAlpha && (vertexAlpha.length !== count || vertexAlpha.some((n) => !(n >= 0 && n <= 1))))
    throw RangeError("Expected alpha between zero and one per vertex");
  return tangents || vertexAlpha ? count * 20 : 0;
}

function setTangents(out: Float32Array, source: Float32Array) {
  for (let i = 0; i < source.length / 4; i++)
    for (let j = 0; j < 4; j++) out[i * 5 + j] = source[i * 4 + j];
}

function detail(
  allocation: Allocation,
  { tangents, vertexAlpha }: MeshData,
  size: number,
  usage: number,
  staging: Optional<Float32Array>,
) {
  const buffer = allocation.buffer({
    label: "Vertex tangents and alpha",
    size,
    usage,
    mappedAtCreation: true,
  });
  const out = new Float32Array(buffer.getMappedRange());
  if (tangents) setTangents(out, tangents);
  for (let i = 0; i < size / 20; i++) out[5 * i + 4] = vertexAlpha?.[i] ?? 1;
  staging?.set(out);
  buffer.unmap();
  return buffer;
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

export class Geometry implements DynamicMesh {
  readonly vertex: GPUBuffer;
  readonly index: GPUBuffer;
  readonly extra: Optional<GPUBuffer>;
  readonly count: number;
  bounds: number[];
  revision = 0;
  private readonly mode: Optional<"upload" | "storage">;
  private staging: Optional<Float32Array<ArrayBuffer>>;
  private readonly device: GPUDevice;
  private owner: Optional<Set<Geometry>>;
  private readonly allocation: Allocation;

  constructor(
    device: GPUDevice,
    data: MeshData,
    owner: Set<Geometry>,
    memory?: Memory,
    mode?: "upload" | "storage",
  ) {
    if (Math.max(data.vertices.byteLength, data.indices.byteLength) > device.limits.maxBufferSize)
      throw RangeError("Mesh exceeds device buffer limits");
    const { vertices, indices } = data;
    if (!vertices.length || vertices.length % stride || !indices.length || indices.length % 3)
      throw RangeError("Expected a triangle mesh with 12 floats per vertex");
    if (indices.some((i) => i >= vertices.length / stride)) throw RangeError("Invalid mesh index");
    if (mode === "storage" && vertices.byteLength > device.limits.maxStorageBufferBindingSize)
      throw RangeError("Mesh exceeds storage binding limit");
    this.device = device;
    this.mode = mode;
    this.bounds = bounds(vertices);
    const bytes = extraBytes(data);
    const ram = mode === "upload" && data.tangents ? bytes : 0;
    this.allocation = new Allocation(device, memory, "Mesh vertices and indices", {
      ram,
      vram: data.vertices.byteLength + data.indices.byteLength + bytes,
    });
    try {
      const usage =
        GPUBufferUsage.VERTEX |
        (mode === "storage"
          ? GPUBufferUsage.STORAGE
          : mode === "upload"
            ? GPUBufferUsage.COPY_DST
            : 0);
      if (ram) this.staging = new Float32Array(ram / 4);
      this.vertex = upload(this.allocation, vertices, usage);
      if (bytes) this.extra = detail(this.allocation, data, bytes, usage, this.staging);
      this.index = upload(this.allocation, data.indices, GPUBufferUsage.INDEX);
    } catch (error) {
      this.allocation.destroy();
      throw error;
    }
    this.count = data.indices.length;
    this.owner = owner;
    owner.add(this);
  }
  write(vertices: Float32Array<ArrayBuffer>, tangents?: Float32Array) {
    if (!this.owner || this.mode !== "upload") throw Error("Mesh does not accept vertex uploads");
    if (vertices.byteLength !== this.vertex.size || Boolean(tangents) !== Boolean(this.staging))
      throw RangeError("Dynamic mesh layout changed");
    const next = bounds(vertices);
    if (this.staging && this.extra && tangents) {
      checkTangents(tangents, vertices.length / stride);
      setTangents(this.staging, tangents);
      this.device.queue.writeBuffer(this.extra, 0, this.staging);
    }
    this.device.queue.writeBuffer(this.vertex, 0, vertices);
    this.bounds = next;
    this.revision++;
  }

  invalidate(min: Vec3, max: Vec3) {
    if (!this.owner || this.mode !== "storage") throw Error("Mesh is not storage writable");
    for (let i = 0; i < 3; i++)
      if (
        !Number.isFinite(Math.fround(min[i])) ||
        !Number.isFinite(Math.fround(max[i])) ||
        min[i] > max[i]
      )
        throw RangeError("Invalid storage mesh bounds");
    this.bounds = box(min, max);
    this.revision++;
  }

  usableOn(device: GPUDevice) {
    return this.device === device && this.owner?.has(this);
  }
  destroy() {
    if (!this.owner?.delete(this)) return;
    this.owner = undefined;
    this.staging = undefined;
    this.allocation.destroy();
  }
}

/** A borrowed view of the renderer’s indexed vertex layout for additional passes. */
export interface IndexedGeometry {
  readonly vertex: GPUBuffer;
  readonly index: GPUBuffer;
  readonly bounds: readonly number[];
  readonly count: number;
}

export function indexedGeometry(device: GPUDevice, mesh: Mesh): IndexedGeometry {
  if (!(mesh instanceof Geometry) || !mesh.usableOn(device))
    throw Error("Expected a live indexed mesh on this device");
  return mesh;
}
