/// <reference lib="es2025.float16" preserve="true" />
import type { Vec3 } from "@crystal/renderer";
import {
  direction,
  dot,
  occluder,
  offset,
  type Patch,
  type Plane,
  point,
  type Receiver,
  type Sample,
  samplePatch,
} from "./patch.ts";

export type { Patch, Plane, Receiver } from "./patch.ts";

export interface BakeOptions {
  width: number;
  height: number;
  receiver: Receiver;
  patches: readonly Patch[];
  samples?: number;
  blockers?: readonly Plane[];
}
export interface Lightmap {
  width: number;
  height: number;
  pixels: Float16Array<ArrayBuffer>;
  sample(u: number, v: number): Vec3;
}

function indirect(
  origin: Vec3,
  normal: Vec3,
  senders: readonly Sample[],
  obstacles: ReturnType<typeof occluder>[],
) {
  const color = [0, 0, 0];
  let sum = 0;
  for (const sender of senders) {
    const ray = offset(sender.position, origin);
    const from = -dot(sender.normal, ray);
    const to = dot(normal, ray);
    if (from <= 0 || to <= 0 || obstacles.some((blocks) => blocks(origin, ray))) continue;
    const squared = dot(ray, ray);
    const factor = (from * to * sender.weight) / (squared * squared);
    sum += factor;
    for (let i = 0; i < 3; i++) color[i] += factor * sender.reflected[i];
  }
  // A close, coarsely sampled source can overestimate the hemisphere's solid angle.
  return color.map((channel) => Math.min(65504, channel / Math.max(1, sum)));
}

export function bakeLightmap({
  width,
  height,
  receiver,
  patches,
  samples = 4,
  blockers = [],
}: BakeOptions): Lightmap {
  for (const n of [width, height, samples])
    if (!Number.isSafeInteger(n) || n < 1) throw RangeError("Invalid bake dimensions");
  const normal = direction(receiver);
  const senders = patches.flatMap((p) => samplePatch(p, samples));
  const obstacles = [...patches, ...blockers].map(occluder);
  const pixels = new Float16Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const origin = point(receiver, (x + 0.5) / width, (y + 0.5) / height);
      const rgb = indirect(origin, normal, senders, obstacles);
      pixels.set([...rgb, 1], 4 * (y * width + x));
    }
  }
  return { width, height, pixels, sample: (u, v) => bilinear(pixels, width, height, u, v) };
}

function bilinear(pixels: Float16Array, width: number, height: number, u: number, v: number): Vec3 {
  if (!Number.isFinite(u) || !Number.isFinite(v))
    throw RangeError("Expected finite UV coordinates");
  const x = Math.max(0, Math.min(width - 1, u * width - 0.5));
  const y = Math.max(0, Math.min(height - 1, v * height - 0.5));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  function row(j: number, c: number) {
    const left = pixels[(j * width + x0) * 4 + c];
    const right = pixels[(j * width + x1) * 4 + c];
    return left + (x - x0) * (right - left);
  }
  function channel(c: number) {
    const top = row(y0, c);
    return top + (y - y0) * (row(y1, c) - top);
  }
  return [channel(0), channel(1), channel(2)];
}

export function uploadLightmap(
  device: GPUDevice,
  { width, height, pixels }: Pick<Lightmap, "width" | "height" | "pixels">,
): GPUTexture {
  if (
    ![width, height].every(
      (n) => Number.isInteger(n) && n > 0 && n <= device.limits.maxTextureDimension2D,
    ) ||
    pixels.byteLength !== width * height * 8
  )
    throw RangeError("Invalid lightmap dimensions");
  const texture = device.createTexture({
    label: "Baked indirect irradiance",
    size: [width, height],
    format: "rgba16float",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  device.queue.writeTexture(
    { texture },
    pixels.buffer,
    { offset: pixels.byteOffset, bytesPerRow: width * 8 },
    [width, height],
  );
  return texture;
}
