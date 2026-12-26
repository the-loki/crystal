import type { Optional } from "@crystal/core";
import type { LightFrame } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { Light } from "./lights.ts";

const gridBytes = 80;
const statsBytes = 20;
const lightBytes = 48;

function bindings(shared: GPUBuffer[]) {
  return shared.map((buffer, index) => ({ binding: index + 3, resource: { buffer } }));
}

export function fixed(device: GPUDevice, memory: Optional<Memory>, maxLights: number) {
  const size = lightBytes * maxLights;
  checkStorage(device, size);
  const ticket = memory?.reserve("Forward+ lights and counters", {
    ram: gridBytes,
    vram: gridBytes + size + statsBytes,
  });
  const buffers: GPUBuffer[] = [];
  function make(label: string, size: number, usage: GPUBufferUsageFlags) {
    const result = device.createBuffer({ label, size, usage });
    buffers.push(result);
    return result;
  }
  function destroy() {
    for (const buffer of buffers) buffer.destroy();
    ticket?.release(buffers.length ? device.queue.onSubmittedWorkDone() : undefined);
    buffers.length = 0;
  }
  try {
    const { STORAGE, COPY_DST, COPY_SRC, UNIFORM } = GPUBufferUsage;
    const grid = make("Light grid", gridBytes, UNIFORM | COPY_DST);
    const lights = make("Point and spot lights", size, STORAGE | COPY_DST);
    const counts = make("Light grid statistics", statsBytes, STORAGE | COPY_DST | COPY_SRC);
    const header = new Float32Array(gridBytes / 4);
    const integers = new Uint32Array(header.buffer, 64);
    function update(frame: LightFrame, columns: number, count: number) {
      header.set(frame.camera.viewProjection);
      integers.set([frame.width, frame.height, columns, count]);
      device.queue.writeBuffer(grid, 0, header);
    }
    // The zero-light path never samples a tile. Use its cleared counter buffer for the required binding.
    const empty = bindings([grid, lights, counts]);
    return { grid, lights, counts, empty, update, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}

function checkStorage(device: GPUDevice, bytes: number) {
  if (
    !Number.isSafeInteger(bytes) ||
    bytes > Math.min(device.limits.maxStorageBufferBindingSize, device.limits.maxBufferSize)
  )
    throw RangeError("Light data exceeds storage buffer limits");
}

export function tileBuffer(
  device: GPUDevice,
  memory: Optional<Memory>,
  buffers: ReturnType<typeof fixed>,
  pipeline: GPUComputePipeline,
  size: number,
) {
  checkStorage(device, size);
  const ticket = memory?.reserve("Forward+ tile lists", { vram: size });
  let tiles: Optional<GPUBuffer>;
  function destroy() {
    tiles?.destroy();
    ticket?.release(tiles ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    tiles = device.createBuffer({
      label: "Forward+ tile lists",
      size,
      usage: GPUBufferUsage.STORAGE,
    });
    const shared = [buffers.grid, buffers.lights, tiles];
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [...shared, buffers.counts].map((buffer, binding) => ({
        binding,
        resource: { buffer },
      })),
    });
    const entries = bindings(shared);
    return { entries, group, size, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}

function pack(out: Float32Array, item: Light, index: number) {
  const offset = index * 12;
  out.set(item.position, offset);
  out[offset + 3] = item.radius;
  for (let c = 0; c < 3; c++) out[offset + 4 + c] = item.color[c] * item.intensity;
  if (item.type === "spot") {
    out[offset + 7] = Math.cos(item.innerAngle);
    const length = Math.hypot(...item.direction);
    for (let c = 0; c < 3; c++) out[offset + 8 + c] = item.direction[c] / length;
    out[offset + 11] = Math.cos(item.outerAngle);
  } else {
    out[offset + 11] = -1;
  }
}

export function upload(
  device: GPUDevice,
  memory: Optional<Memory>,
  target: GPUBuffer,
  items: readonly Light[],
) {
  if (!items.length) return;
  const bytes = items.length * lightBytes;
  const staging = memory?.reserve("Light uploads", { ram: bytes });
  try {
    const data = new Float32Array(bytes / 4);
    for (let i = 0; i < items.length; i++) pack(data, items[i], i);
    device.queue.writeBuffer(target, 0, data);
  } finally {
    staging?.release();
  }
}

export async function read(device: GPUDevice, memory: Optional<Memory>, counts: GPUBuffer) {
  const ticket = memory?.reserve("Light stats readback", { ram: statsBytes, vram: statsBytes });
  let buffer: Optional<GPUBuffer>;
  try {
    buffer = device.createBuffer({
      label: "Light stats readback",
      size: statsBytes,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(counts, 0, buffer, 0, statsBytes);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const [activeTiles, references, maxCandidates, overflowTiles, dropped] = new Uint32Array(
      buffer.getMappedRange(),
    );
    return { activeTiles, references, maxCandidates, overflowTiles, dropped };
  } finally {
    buffer?.destroy();
    ticket?.release(buffer ? device.queue.onSubmittedWorkDone() : undefined);
  }
}
