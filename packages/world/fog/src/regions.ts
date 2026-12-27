import type { ScreenInputs } from "@crystal/renderer";
import { validateShape } from "@crystal/volumes";
import { bounded, type FogNoise, type FogOptions, type FogVolume } from "./settings.ts";

export const limit = 32;
const stride = 28;
export const regionBytes = limit * stride * 4;

function packNoise(out: Float32Array, i: number, noise: FogNoise, time: number) {
  const { scale, amount = 1, offset = [0, 0, 0], velocity = [0, 0, 0] } = noise;
  if (scale.length !== 3 || offset.length !== 3 || velocity.length !== 3)
    throw RangeError("Expected 3D fog noise");
  bounded(amount, 0, 1, "noise amount");
  out[i + 3] = amount;
  for (let c = 0; c < 3; c++) {
    bounded(scale[c], 1e-6, 1e11, "noise scale");
    bounded(velocity[c], -1e11, 1e11, "noise velocity");
    bounded(offset[c], -1e11, 1e11, "noise offset");
    out[i + c] = 1 / scale[c];
    // Keep the phase small before rounding to float on the GPU.
    out[i + 4 + c] = ((offset[c] + velocity[c] * time) / scale[c]) % 4096;
  }
}

function region(out: Float32Array, i: number, volume: FogVolume, time: number) {
  const {
    shape,
    density,
    blendRadius = 0,
    weight = 1,
    albedo = [1, 1, 1],
    emission = [0, 0, 0],
  } = volume;
  validateShape(shape);
  bounded(density, 0, 1e6, "volume density");
  bounded(weight, 0, 1, "volume weight");
  bounded(blendRadius, 0, 1e12, "volume transition");
  if (albedo.length !== 3 || emission.length !== 3) throw RangeError("Expected RGB fog colors");
  for (const c of albedo) bounded(c, 0, 1, "albedo");
  for (const c of emission) bounded(c, 0, 65504, "emission");
  out.fill(0, i, i + stride);
  switch (shape.type) {
    case "global":
      break;
    case "sphere":
      out.set([...shape.center, 1, shape.radius], i);
      break;
    case "box": {
      const rotation = shape.rotation ?? [0, 0, 0, 1];
      const length = Math.hypot(...rotation);
      out.set([...shape.center, 2, ...shape.halfExtents], i);
      for (let c = 0; c < 4; c++) out[i + 8 + c] = rotation[c] / length;
      break;
    }
    case "capsule":
      out.set([...shape.a, 3], i);
      for (let c = 0; c < 3; c++) out[i + 4 + c] = shape.b[c] - shape.a[c];
      out[i + 7] = shape.radius;
      break;
    default:
      throw RangeError("Invalid local fog shape");
  }
  for (let j = 0; j < 8; j++) bounded(out[i + j], -1e12, 1e12, "volume bounds");
  out.set(albedo, i + 12);
  out[i + 15] = density * weight;
  for (let c = 0; c < 3; c++) out[i + 16 + c] = emission[c] * weight;
  out[i + 19] = blendRadius;
  if (volume.noise) packNoise(out, i + 20, volume.noise, time);
}

export function dimensions(device: GPUDevice, { depth }: ScreenInputs, settings: FogOptions) {
  const { slices = 48, tileSize = 12, volumes = [], lightRadius = 0.2, lights = 1 } = settings;
  bounded(lights, 0, 1e6, "local light strength");
  bounded(lightRadius, 0.001, 1e6, "light radius");
  if (volumes.length > limit) throw RangeError("Too many local fog volumes");
  if (!Number.isInteger(tileSize) || tileSize < 4 || tileSize > 64)
    throw RangeError("Expected a fog tile from 4 to 64 pixels");
  if (!Number.isInteger(slices) || slices < 4 || slices > 192)
    throw RangeError("Expected 4 to 192 fog slices");
  const size = {
    width: Math.ceil(depth.width / tileSize),
    height: Math.ceil(depth.height / tileSize),
    depthOrArrayLayers: slices + 1,
  };
  if (Math.max(size.width, size.height, slices + 1) > device.limits.maxTextureDimension3D)
    throw RangeError("Fog field exceeds 3D texture limits");
  return size;
}

export function packRegions(frame: Float32Array, regions: Float32Array, options: FogOptions) {
  const { slices = 48, volumes = [], lightRadius = 0.2, lights = 1 } = options;
  const time = options.time ?? 0;
  bounded(time, -1e12, 1e12, "time");
  let count = 0;
  for (const volume of volumes) {
    if (volume.enabled === false) continue;
    region(regions, count * stride, volume, time);
    count++;
  }
  frame.set([slices, count, lights, lightRadius ** 2], 60);
  return count * stride;
}
