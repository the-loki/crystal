import type { Memory } from "@crystal/resources";
export type Vec3 = readonly [number, number, number];
export interface MeshData {
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface Mesh {
  destroy(): void;
}

export interface Instance {
  motionId?: number | string;
  model: Float32Array;
  tint?: Vec3;
  roughness?: number;
  metallic?: number;
  emissive?: number;
}

export const surfaceIds = {
  solid: 0,
  water: 1,
  wood: 2,
  stone: 3,
  foliage: 4,
  metal: 5,
  tile: 6,
  custom: 7,
};
export type SurfaceKind = keyof typeof surfaceIds;
export interface Batch {
  occluder?: boolean;
  castShadow?: boolean;
  surface?: SurfaceKind;
  materialGroup?: GPUBindGroup;
  mesh: Mesh;
  lightmap?: GPUTextureView;
  albedoMap?: GPUTextureView;
  instances: readonly Instance[];
  revision?: number;
}

export interface Environment {
  sunDirection: Vec3;
  sunColor: Vec3;
  skyTop: Vec3;
  skyHorizon: Vec3;
  ambient: Vec3;
  fogColor: Vec3;
  fogDensity: number;
  exposure: number;
  shadowCenter: Vec3;
  shadowRadius: number;
  shadowBias: number;
}
export interface TemporalInputs {
  readonly depth: GPUTexture;
  readonly motion: GPUTexture;
  readonly jitter: readonly [number, number];
  readonly preExposure: number;
  readonly reset: boolean;
}

export interface Frame {
  overlay?(pass: GPURenderPassEncoder, frame: Frame): void;
  occlusion?: boolean;
  jitter?: readonly [number, number];
  resetHistory?: boolean;
  time?: number;
  clipPlane?: readonly [number, number, number, number];
  environment?: Partial<Environment>;
  width: number;
  height: number;
  camera: { viewProjection: Float32Array; position: Vec3 };
  batches: readonly Batch[];
  msaa?: boolean;
  shadows?: boolean;
}

export interface MaterialBinding {
  code: string;
  layout: GPUBindGroupLayout;
  group: GPUBindGroup;
}

export interface ShadowFrame {
  light: Float32Array;
  camera: Vec3;
  batches: readonly Batch[];
  bounds(mesh: Mesh): readonly number[];
  draw(depth: GPUTextureView, project?: GPUBindGroup, offset?: number): void;
}

export interface ShadowPass {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly casterLayout?: GPUBindGroupLayout;
  record(frame: ShadowFrame): void;
  capture?(encoder: GPUCommandEncoder): void;
  abort?(): void;
  destroy?(): void;
}

export interface ShadowMap {
  readonly wgsl: string;
  create(device: GPUDevice, memory?: Memory): ShadowPass;
}

export type LightFrame = Pick<Frame, "width" | "height" | "camera">;
export interface LightPass {
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly wgsl: string;
  record(encoder: GPUCommandEncoder, frame: LightFrame): readonly GPUBindGroupEntry[];
  destroy(): void;
}

export interface LocalLights {
  create(device: GPUDevice, memory?: Memory): LightPass;
}

export interface RendererOptions {
  occlusion?: boolean;
  motion?: boolean;
  lights?: LocalLights;
  shadow?: ShadowMap;
  material?: MaterialBinding;
  memory?: Memory;
  shadowSize?: number;
  surfaceWGSL?: string;
  skyWGSL?: string;
}
