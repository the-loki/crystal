import { textureBytes } from "@crystal/resources";

export type AerialMode = "off" | "half" | "full";

export interface AerialOptions {
  mode?: AerialMode;
  steps?: number;
}

export function aerialSettings({
  mode = "full",
  steps = 56,
}: AerialOptions = {}): Required<AerialOptions> {
  if (
    !["half", "off", "full"].includes(mode) ||
    !Number.isInteger(steps) ||
    steps < 4 ||
    steps > 96
  )
    throw RangeError("Invalid aerial cloud settings");
  return { mode, steps };
}

export function aerialSize(w: number, h: number, mode: AerialMode) {
  if (![w, h].every((n) => Number.isInteger(n) && n >= 1 && n <= 32768))
    throw RangeError("Invalid aerial cloud dimensions");
  if (mode === "off") return { width: 0, height: 0, layerBytes: 0, uniformBytes: 0 };
  const half = mode === "half";
  const width = half ? Math.ceil(w / 2) : w;
  const height = half ? Math.ceil(h / 2) : h;
  const layerBytes = half ? textureBytes({ width, height, format: "rgba16float" }) : 0;
  return { width, height, layerBytes, uniformBytes: 80 };
}
