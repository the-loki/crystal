/// <reference lib="es2025.float16" />
import type { Memory } from "@crystal/resources";
import type { Maps } from "./bake.ts";
import { type ProbeSize, uniformBytes } from "./config.ts";

export function allocate(device: GPUDevice, size: ProbeSize, memory?: Memory) {
  const reservation = memory?.reserve("HDR environment probe", { vram: size.bytes });
  const resources: (GPUBuffer | GPUTexture)[] = [];
  const destroy = () => {
    for (const r of resources) r.destroy();
    reservation?.release(device.queue.onSubmittedWorkDone());
  };
  function texture(name: string, width: number, layers = 6, mipLevelCount = 1) {
    const value = device.createTexture({
      label: `Environment ${name}`,
      size: [width, width, layers],
      format: "rgba16float",
      mipLevelCount,
      usage:
        GPUTextureUsage.STORAGE_BINDING |
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.COPY_SRC,
    });
    resources.push(value);
    return value;
  }
  try {
    const controls = device.createBuffer({
      label: "Environment orientation",
      size: uniformBytes,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    resources.push(controls);
    const maps = {
      specular: texture("specular", size.size, 6, size.levels),
      diffuse: texture("diffuse", size.diffuse),
      brdf: texture("BRDF", size.table, 1),
    };
    return { maps, controls, destroy };
  } catch (e) {
    destroy();
    throw e;
  }
}

export interface ProbeSample {
  map: keyof Maps;
  face?: number;
  mip?: number;
  x: number;
  y: number;
}

export async function read(device: GPUDevice, maps: Maps, point: ProbeSample, memory?: Memory) {
  if (!Object.hasOwn(maps, point.map)) throw RangeError("Probe sample out of bounds");
  return readPixel(device, maps[point.map], point, memory);
}
export async function readPixel(
  device: GPUDevice,
  texture: GPUTexture,
  { face = 0, mip = 0, x, y }: Omit<ProbeSample, "map">,
  memory?: Memory,
) {
  if (
    ![face, mip, x, y].every((v) => Number.isInteger(v) && v >= 0) ||
    face >= texture.depthOrArrayLayers ||
    mip >= texture.mipLevelCount ||
    x >= texture.width >> mip ||
    y >= texture.height >> mip
  )
    throw RangeError("Probe sample out of bounds");
  const ticket = memory?.reserve("Environment sample", { ram: 8, vram: 8 });
  try {
    const pixel = device.createBuffer({
      label: "Environment sample",
      size: 8,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    try {
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer(
        { texture, mipLevel: mip, origin: [x, y, face] },
        { buffer: pixel },
        [1, 1],
      );
      device.queue.submit([encoder.finish()]);
      await pixel.mapAsync(GPUMapMode.READ);
      return Array.from(new Float16Array(pixel.getMappedRange()));
    } finally {
      pixel.destroy();
    }
  } finally {
    ticket?.release();
  }
}
