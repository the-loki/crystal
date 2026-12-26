import { invert, type Vec3 } from "@crystal/geometry";
import type { ScreenInputs } from "@crystal/renderer";
import type { Volume } from "@crystal/volumes";

export interface FogNoise {
  scale: Vec3;
  velocity?: Vec3;
  offset?: Vec3;
  amount?: number;
}

export interface FogVolume extends Pick<Volume, "shape" | "weight" | "blendRadius" | "enabled"> {
  density: number;
  albedo?: Vec3;
  emission?: Vec3;
  noise?: FogNoise;
}

export interface HeightLayer {
  density: number;
  height?: number;
  falloff?: number;
}

export interface FogOptions {
  mode?: "height" | "off" | "volume";
  volumes?: readonly FogVolume[];
  time?: number;
  tileSize?: number;
  slices?: number;
  lights?: number;
  lightRadius?: number;
  shadows?: boolean;
  layers?: readonly HeightLayer[];
  color?: Vec3;
  sun?: number;
  anisotropy?: number;
  start?: number;
  distance?: number;
  sky?: boolean;
}

export const frameBytes = 64 * 4;

export function bounded(value: number, lower: number, upper: number, label: string) {
  if (!Number.isFinite(value) || value < lower || value > upper)
    throw RangeError(`Invalid fog ${label}`);
}

export function validate(color: GPUTexture, frame: ScreenInputs) {
  const { depth, preExposure } = frame;
  if (
    color.format !== "rgba16float" ||
    color.sampleCount !== 1 ||
    !(color.usage & GPUTextureUsage.RENDER_ATTACHMENT)
  )
    throw RangeError("Expected a resolved HDR attachment");
  if (
    !(depth.usage & GPUTextureUsage.TEXTURE_BINDING) ||
    depth.format !== "depth32float" ||
    depth.width !== color.width ||
    depth.height !== color.height ||
    ![1, 4].includes(depth.sampleCount)
  )
    throw RangeError("Expected a matching depth texture");
  for (const texture of [color, depth]) {
    if (
      texture.dimension !== "2d" ||
      texture.depthOrArrayLayers !== 1 ||
      texture.mipLevelCount !== 1
    )
      throw RangeError("Expected single-level 2D inputs");
  }
  if (!(preExposure > 0) || !Number.isFinite(Math.fround(preExposure)))
    throw RangeError("Invalid pre-exposure");
}

function putLayer(
  out: Float32Array,
  index: number,
  { density, height = 0, falloff = 0 }: HeightLayer,
) {
  bounded(density, 0, 1e6, "density");
  bounded(height, -1e12, 1e12, "height");
  bounded(falloff, 0, 1e6, "falloff");
  out.set([density, height, falloff, 0], index);
}

export function packFrame(out: Float32Array, frame: ScreenInputs, options: FogOptions) {
  const {
    color = [0.45, 0.58, 0.72],
    layers = [{ density: 0.012, falloff: 0.1 }],
    sun = 1,
    anisotropy = 0.2,
    start = 0,
    distance = 100,
    sky = true,
  } = options;
  if (layers.length > 2) throw RangeError("Expected up to two fog layers");
  bounded(start, 0, 1e12, "start");
  bounded(distance, 0, 1e12, "distance");
  if (Math.fround(start) >= Math.fround(distance))
    throw RangeError("Fog end must exceed its start");
  bounded(sun, 0, 1e6, "sun");
  bounded(anisotropy, -0.95, 0.95, "anisotropy");
  if (color.length !== 3) throw RangeError("Invalid fog color");
  for (const c of color) bounded(c, 0, 65504, "color");
  out.fill(0);
  out.set(invert(frame.camera.viewProjection));
  out.set(frame.lightProjection, 16);
  out.set([...frame.camera.position, frame.preExposure], 32);
  out.set([...frame.sunDirection, frame.shadowBias], 36);
  out.set([...frame.sunColor.map((c) => c * sun), anisotropy], 40);
  out.set([...color, Number(sky)], 44);
  out.set([start, distance, frame.depth.width, frame.depth.height], 48);
  for (const [i, layer] of layers.entries()) putLayer(out, 52 + i * 4, layer);
  if (!out.every(Number.isFinite) || Math.hypot(...frame.sunDirection) < 1e-6)
    throw RangeError("Invalid fog frame");
}
