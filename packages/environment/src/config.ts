import type { Vec3 } from "@crystal/geometry";
import { type Memory, textureBytes } from "@crystal/resources";

export interface ProbeOptions {
  memory?: Memory;
  size?: number;
  samples?: number;
}

export interface ProbeBox {
  center: Vec3;
  halfExtents: Vec3;
  position?: Vec3;
}

export interface ProbeSettings {
  yaw?: number;
  intensity?: number;
  box?: ProbeBox;
}

export const uniformBytes = 64;

function image(side: number, layers = 6, levels = 1) {
  return textureBytes({
    width: side,
    height: side,
    depthOrArrayLayers: layers,
    mipLevelCount: levels,
    format: "rgba16float",
  });
}
export function probeSize({ size = 128, samples = 128 }: ProbeOptions = {}) {
  if (!Number.isInteger(Math.log2(size)) || size < 16 || size > 512 || !Number.isInteger(size))
    throw RangeError("Probe face size must be a power of two from 16 to 512");
  if (!Number.isInteger(samples) || samples < 16 || samples > 1024)
    throw RangeError("Probe filter requires 16 to 1024 samples");
  const levels = Math.log2(size) + 1;
  const diffuse = Math.min(32, size);
  const table = 128;
  const bytes = uniformBytes + image(size, 6, levels) + image(diffuse) + image(table, 1);
  return { size, levels, diffuse, table, bytes, samples };
}
export type ProbeSize = ReturnType<typeof probeSize>;

function valid(v: Vec3) {
  return v.length === 3 && v.every((n) => Number.isFinite(n) && Math.abs(n) <= 1e11);
}

export function parameters({ intensity = 1, yaw = 0, box }: ProbeSettings) {
  if (!Number.isFinite(intensity) || intensity < 0 || intensity > 65504 || !Number.isFinite(yaw))
    throw RangeError("Invalid environment intensity or rotation");
  const values = new Float32Array(uniformBytes / 4);
  values.set([Math.cos(yaw), Math.sin(yaw), intensity, Number(!!box)]);
  if (box) {
    const { center, halfExtents, position = center } = box;
    if (
      !valid(center) ||
      !valid(halfExtents) ||
      !valid(position) ||
      halfExtents.some(
        (r, i) =>
          r < 1e-5 || Math.abs(Math.fround(position[i]) - Math.fround(center[i])) >= Math.fround(r),
      )
    )
      throw RangeError("The probe must be inside a finite projection box");
    values.set(center, 4);
    values.set(halfExtents, 8);
    values.set(position, 12);
  }
  return values;
}
