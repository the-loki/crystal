import {
  type Batch,
  type Environment,
  type IndexedGeometry,
  indexedGeometry,
  type Vec3,
} from "@crystal/renderer";
import { type Memory, textureBytes } from "@crystal/resources";
import { probeSize } from "./config.ts";

export interface LocalReflectionOptions {
  size?: number;
  capacity?: number;
  memory?: Memory;
}
export interface LocalReflectionFrame {
  position: Vec3;
  lighting: Pick<Environment, "sunDirection" | "sunColor" | "ambient">;
  batches: readonly Batch[];
  staticRevision?: number;
}
export interface LocalReflectionSettings {
  range?: number;
  radius?: number;
  projection?: number;
  strength?: number;
}
export function reflectionSettings({
  range = 72,
  radius = 12,
  projection = 14,
  strength = 1,
}: LocalReflectionSettings = {}) {
  if (
    !(
      range >= 0.1 &&
      range <= 1e8 &&
      radius >= 0.01 &&
      radius <= 1e8 &&
      projection >= 0.01 &&
      projection <= 1e8 &&
      strength >= 0 &&
      strength <= 1
    )
  )
    throw RangeError("Invalid local reflection distances or strength");
  return { range, radius, projection, strength };
}
export const controlBytes = 64;
const stride = 20;
export function localReflectionSize({ size = 128, capacity = 256 }: LocalReflectionOptions = {}) {
  const { levels } = probeSize({ size });
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 65536)
    throw RangeError("Invalid local reflection capacity");
  const ram = controlBytes + capacity * stride * 4;
  const color = textureBytes({
    width: size,
    height: size,
    depthOrArrayLayers: 6,
    mipLevelCount: levels,
    format: "rgba16float",
  });
  const depth = textureBytes({ width: size, height: size, format: "depth32float" });
  return { size, levels, capacity, ram, vram: ram + color + depth };
}
export type LocalSize = ReturnType<typeof localReflectionSize>;
export type Draw = { mesh: Batch["mesh"]; geometry: IndexedGeometry; first: number; count: number };

function nearby(m: Float32Array, b: readonly number[], p: Vec3, range: number) {
  for (let i = 0; i < 3; i++) {
    const center = m[i] * b[0] + m[i + 4] * b[1] + m[i + 8] * b[2] + m[i + 12];
    const extent = Math.abs(m[i]) * b[4] + Math.abs(m[i + 4]) * b[5] + Math.abs(m[i + 8]) * b[6];
    if (Math.abs(center - p[i]) > range + extent) return false;
  }
  return true;
}

function finite(m: Float32Array) {
  if (m.length !== 16) return false;
  for (let i = 0; i < 16; i++) if (!Number.isFinite(m[i])) return false;
  return true;
}
function check(v: Vec3, positive = false) {
  if (
    v.length !== 3 ||
    !v.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e11 && (!positive || x >= 0))
  )
    throw RangeError("Invalid reflection vector");
}

export function controls(
  data: Float32Array,
  frame: LocalReflectionFrame,
  settings: Required<LocalReflectionSettings>,
) {
  const {
    position,
    lighting: { sunDirection: s, sunColor, ambient },
  } = frame;
  const { range, radius, projection, strength } = settings;
  check(position);
  check(s);
  check(sunColor, true);
  check(ambient, true);
  const length = Math.hypot(...s);
  if (length < 1e-6) throw RangeError("Expected a direction for reflected light");
  data.set([
    ...position,
    range,
    s[0] / length,
    s[1] / length,
    s[2] / length,
    radius,
    ...sunColor,
    strength,
    ...ambient,
    projection,
  ]);
}

export function pack(
  device: GPUDevice,
  data: Float32Array,
  { position, batches }: LocalReflectionFrame,
  range: number,
) {
  const draws: Draw[] = [];
  let instances = 0,
    omitted = 0,
    triangles = 0;
  for (const { mesh, transparent, instances: list } of batches) {
    if (transparent || !list.length) continue;
    const geometry = indexedGeometry(device, mesh);
    const first = instances;
    for (const { model, tint, emissive = 0 } of list) {
      if (!nearby(model, geometry.bounds, position, range)) continue;
      const offset = controlBytes / 4 + instances * stride;
      if (offset + stride > data.length) {
        omitted++;
        continue;
      }
      if (!finite(model) || !Number.isFinite(emissive))
        throw RangeError("Invalid reflection instance");
      if (tint) check(tint, true);
      data.set(model, offset);
      data[offset + 16] = tint?.[0] ?? 1;
      data[offset + 17] = tint?.[1] ?? 1;
      data[offset + 18] = tint?.[2] ?? 1;
      data[offset + 19] = emissive;
      instances++;
    }
    if (first === instances) continue;
    const count = instances - first;
    draws.push({ mesh, geometry, first, count });
    triangles += (count * geometry.count) / 3;
  }
  return { draws, instances, omitted, triangles, bytes: instances * stride * 4 };
}

export type LocalCache = {
  revision: number;
  batches: WeakRef<readonly Batch[]>;
  origin: Vec3;
  margin: number;
  draws: Draw[];
};

export function canReuse(
  device: GPUDevice,
  cache: LocalCache,
  { staticRevision, batches, position }: LocalReflectionFrame,
) {
  if (staticRevision !== cache.revision || cache.batches.deref() !== batches) return false;
  if (cache.origin.some((v, i) => Math.abs(v - position[i]) > cache.margin)) return false;
  for (const { mesh } of cache.draws) indexedGeometry(device, mesh);
  return true;
}
