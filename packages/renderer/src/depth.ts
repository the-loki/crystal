import type { RendererOptions } from "./types.ts";

export function depthMode({ invertedDepth = false, motion = false }: RendererOptions) {
  if (typeof invertedDepth !== "boolean") throw TypeError("Invalid depth direction");
  return {
    inverted: invertedDepth,
    format: invertedDepth || motion ? "depth32float" : "depth24plus",
    far: invertedDepth ? 0 : 1,
    compare: invertedDepth ? "greater" : "less",
    inclusive: invertedDepth ? "greater-equal" : "less-equal",
  } as const;
}

export type DepthMode = ReturnType<typeof depthMode>;
