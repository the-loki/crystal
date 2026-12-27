import { textureBytes } from "@crystal/resources";

export type ReflectionMode = "off" | "half" | "full";
export interface ReflectionOptions {
  mode?: ReflectionMode;
  distance?: number;
  thickness?: number;
  strength?: number;
  maxRoughness?: number;
  steps?: number;
  edge?: number;
}
export function reflectionSettings({
  mode = "half",
  distance = 45,
  thickness = 0.2,
  strength = 1,
  maxRoughness = 0.52,
  steps = 72,
  edge = 0.08,
}: ReflectionOptions = {}): Required<ReflectionOptions> {
  if (
    !["half", "off", "full"].includes(mode) ||
    !Number.isInteger(steps) ||
    steps < 4 ||
    steps > 512 ||
    !(distance >= 0.01 && distance <= 1e6) ||
    !(thickness >= 0.0001 && thickness <= 1e4) ||
    !(strength >= 0 && strength <= 1) ||
    !(maxRoughness >= 0.07 && maxRoughness <= 1) ||
    !(edge >= 0.001 && edge <= 0.5)
  )
    throw RangeError("Invalid reflection settings");
  return { mode, distance, thickness, strength, maxRoughness, steps, edge };
}
export function reflectionSize(w: number, h: number, mode: ReflectionMode) {
  if (![w, h].every((n) => Number.isInteger(n) && n >= 1 && n <= 32768))
    throw RangeError("Invalid reflection size");
  const scale = mode === "half" ? 2 : 1;
  const levels = 5;
  const tile = 2 ** levels;
  const width = Math.ceil(w / scale),
    height = Math.ceil(h / scale);
  const paddedWidth = (Math.ceil(w / tile) * tile) / 2,
    paddedHeight = (Math.ceil(h / tile) * tile) / 2;
  const hitBytes = mode === "off" ? 0 : textureBytes({ width, height, format: "rgba16float" });
  const pyramidBytes =
    mode === "off"
      ? 0
      : textureBytes({
          width: paddedWidth,
          height: paddedHeight,
          mipLevelCount: levels,
          format: "r32float",
        });
  return { width, height, paddedWidth, paddedHeight, levels, hitBytes, pyramidBytes };
}
export type ReflectionSize = ReturnType<typeof reflectionSize>;
