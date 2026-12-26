import type { Size } from "./select.ts";

export interface Texture extends Size {
  id: string;
  device: string;
  state: string;
  format: "rgba16float" | "rg16float" | "depth32float" | "r32float" | "r8unorm";
  samples: number;
}

export interface Motion extends Texture {
  direction: "current-to-previous";
  space: "render-pixels";
  includesCamera: true;
  jittered: false;
  dilated: false;
}

export interface Camera {
  view: Float32Array;
  projection: Float32Array;
  near: number;
  far: number;
  fovY: number;
  invertedDepth: boolean;
}

export interface NativeCommands {
  id: string;
  device: string;
  inputsReady: string;
  outputReady: string;
}

export interface TemporalFrame {
  view: string;
  index: number;
  quality: string;
  command: NativeCommands;
  camera: Camera;
  jitter: readonly [number, number];
  deltaMs: number;
  preExposure: number;
  colorSpace: "linear-scRGB";
  reset?: boolean;
  color: Texture;
  output: Texture;
  depth: Texture;
  motion: Motion;
  exposure?: Texture;
  reactive?: Texture;
  transparency?: Texture;
  responsive?: Texture;
}
