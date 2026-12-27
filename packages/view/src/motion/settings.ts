import { textureBytes } from "@crystal/resources";

export type MotionMode = "off" | "half" | "full";
export interface MotionOptions {
  mode?: MotionMode;
  shutter?: number;
  targetFps?: number;
  maxRadius?: number;
  samples?: number;
}

export function motionSettings({
  mode = "half",
  shutter = 0.34,
  targetFps = 60,
  maxRadius = 12,
  samples = 9,
}: MotionOptions = {}): Required<MotionOptions> {
  if (
    !["half", "full", "off"].includes(mode) ||
    !Number.isFinite(shutter) ||
    !(shutter >= 0 && shutter <= 1) ||
    !Number.isInteger(targetFps) ||
    targetFps < 0 ||
    targetFps > 240 ||
    !Number.isFinite(maxRadius) ||
    !(maxRadius >= 1 && maxRadius <= 16) ||
    !Number.isInteger(samples) ||
    samples < 5 ||
    samples > 25 ||
    samples % 2 === 0
  )
    throw RangeError("Invalid motion blur settings");
  return { mode, shutter, targetFps, maxRadius, samples };
}

export function exposure({ shutter, targetFps }: Required<MotionOptions>, dt: number) {
  if (!Number.isFinite(dt) || dt < 0) throw RangeError("Invalid motion interval");
  if (!dt || dt > 0.125) return 0;
  // Motion is the displacement over a whole frame. Sample half the shutter on each side.
  return shutter * 0.5 * (targetFps ? Math.min(4, 1 / (targetFps * dt)) : 1);
}

export function motionSize(w: number, h: number, vw: number, vh: number, mode: MotionMode) {
  if (![w, h, vw, vh].every((n) => Number.isInteger(n) && n >= 1 && n <= 32768) || vw > w || vh > h)
    throw RangeError("Invalid motion blur dimensions");
  const divisor = mode === "half" ? 2 : 1;
  const width = Math.ceil(w / divisor),
    height = Math.ceil(h / divisor);
  const tileWidth = Math.ceil(vw / 16),
    tileHeight = Math.ceil(vh / 16);
  const bytes = (width: number, height: number) =>
    mode === "off" ? 0 : textureBytes({ width, height, format: "rgba16float" });
  return {
    width,
    height,
    tileWidth,
    tileHeight,
    layerBytes: bytes(width, height),
    tileBytes: bytes(tileWidth, tileHeight),
    uniformBytes: mode === "off" ? 0 : 64,
  };
}
