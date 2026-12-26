import { invert } from "@crystal/geometry";
import type { ScreenInputs } from "@crystal/renderer";

export interface OcclusionOptions {
  mode?: "half" | "full" | "off";
  radius?: number;
  intensity?: number;
  bias?: number;
  maxPixels?: number;
  slices?: number;
  steps?: number;
}

export const parameterBytes = 28 * 4;
export function settings(options: OcclusionOptions) {
  const {
    mode = "half",
    radius = 0.8,
    intensity = 1,
    bias = 0.04,
    maxPixels = 64,
    slices = 3,
    steps = 4,
  } = options;
  if (mode !== "half" && mode !== "full" && mode !== "off") throw RangeError("Invalid AO mode");
  if (!(radius >= 1e-5 && radius <= 1e6)) throw RangeError("Invalid AO radius");
  if (!(intensity >= 0 && intensity <= 4)) throw RangeError("Invalid AO intensity");
  if (!(bias >= 0 && bias <= 0.8)) throw RangeError("Invalid AO bias");
  if (!(maxPixels >= 1 && maxPixels <= 512)) throw RangeError("Invalid AO pixel limit");
  if (!(Number.isInteger(slices) && slices >= 1 && slices <= 8))
    throw RangeError("Invalid AO slices");
  if (!(Number.isInteger(steps) && steps >= 1 && steps <= 12)) throw RangeError("Invalid AO steps");
  return {
    mode,
    radius,
    intensity,
    bias,
    maxPixels,
    slices,
    steps,
  } satisfies Required<OcclusionOptions>;
}

function compatible(texture: GPUTexture, color: GPUTexture, usage: number) {
  if (
    texture.dimension !== "2d" ||
    texture.sampleCount !== 1 ||
    texture.depthOrArrayLayers !== 1 ||
    texture.mipLevelCount !== 1 ||
    !(texture.usage & usage) ||
    texture.width !== color.width ||
    texture.height !== color.height
  )
    throw RangeError("Expected matching single-sample 2D AO surfaces");
}

export function inputs(color: GPUTexture, frame: ScreenInputs) {
  const { depth, normalRoughness, indirect } = frame;
  if (color.format !== "rgba16float" || color === indirect)
    throw RangeError("Expected a separate HDR scene attachment");
  if (depth.format !== "depth24plus" && depth.format !== "depth32float")
    throw RangeError("Expected AO depth");
  if (normalRoughness?.format !== "rgba8unorm" || indirect?.format !== "rgba16float")
    throw RangeError("Enable renderer surfaceData for ambient occlusion");
  compatible(color, color, GPUTextureUsage.RENDER_ATTACHMENT);
  compatible(depth, color, GPUTextureUsage.TEXTURE_BINDING);
  compatible(indirect, color, GPUTextureUsage.TEXTURE_BINDING);
  compatible(normalRoughness, color, GPUTextureUsage.TEXTURE_BINDING);
  return { depth, normalRoughness, indirect };
}

export function pack(out: Float32Array, frame: ScreenInputs, options: Required<OcclusionOptions>) {
  const { radius, intensity, bias, maxPixels, slices, steps, mode } = options;
  const scale = mode === "half" ? 2 : 1;
  const { width, height } = frame.depth;
  out.set(invert(frame.camera.viewProjection));
  out.set([width, height, scale, maxPixels, radius, bias, intensity, slices, steps], 16);
  out[25] = frame.camera.invertedDepth ? 0 : 1;
  return { width: Math.ceil(width / scale), height: Math.ceil(height / scale) };
}
