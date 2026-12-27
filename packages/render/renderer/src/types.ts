import type { Optional } from "@crystal/core";
import type { Memory } from "@crystal/resources";
import type { Variant } from "./materials/pbr.ts";
export type Vec3 = readonly [number, number, number];
export interface MeshData {
  vertices: Float32Array;
  tangents?: Float32Array;
  vertexAlpha?: Float32Array;
  indices: Uint32Array;
}

export interface Mesh {
  readonly revision?: number;
  destroy(): void;
}
export interface DynamicMesh extends Mesh {
  readonly vertex: GPUBuffer;
  readonly extra: Optional<GPUBuffer>;
  readonly revision: number;
  write(vertices: Float32Array<ArrayBuffer>, tangents?: Float32Array): void;
  invalidate(min: Vec3, max: Vec3): void;
}

export interface Instance {
  motionId?: number | string;
  model: Float32Array;
  tint?: Vec3;
  roughness?: number;
  metallic?: number;
  emissive?: number;
  /** Finite scalar for the custom surface, independent of emitted light. */
  parameter?: number;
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
export interface MaterialOptions {
  /** Override the custom surface for this material, compiled on first use. */
  surfaceWGSL?: SurfaceProgram;
  sampler?: GPUSampler;
  variant?: number;
  normalMap?: GPUTextureView;
  normalScale?: number;
  ormMap?: GPUTextureView;
  occlusionMap?: GPUTextureView;
  occlusionStrength?: number;
  emissiveMap?: GPUTextureView;
  emission?: Vec3;
  maskMap?: GPUTextureView;
  opacity?: number;
  coat?: number;
  coatRoughness?: number;
  alphaCutoff?: number;
}

export interface Material {
  readonly masked: boolean;
  readonly maskRevision: number;
  invalidateMask(): void;
  destroy(): void;
}

export interface Batch {
  pbr?: Material;
  occluder?: boolean;
  transparent?: boolean | "foreground";
  castShadow?: boolean;
  /** A depth proxy for the sun, excluded from camera, motion and occlusion geometry. */
  shadowOnly?: boolean;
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
  /** Scale baked irradiance from the lightmap and probe volume in this view. Defaults to one. */
  bakedIntensity?: number;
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

export interface ScreenBinding {
  readonly wgsl: string;
  readonly entries: readonly GPUBindGroupEntry[];
}

export interface ScreenInputs {
  readonly indirect?: GPUTexture;
  readonly normalRoughness?: GPUTexture;
  readonly depth: GPUTexture;
  readonly camera: Frame["camera"];
  readonly preExposure: number;
  readonly sunDirection: Vec3;
  readonly sunColor: Vec3;
  readonly lightProjection: Float32Array;
  readonly shadowBias: number;
  readonly shadow?: ScreenBinding;
  readonly sunFilter?: ScreenBinding;
  readonly lights?: ScreenBinding;
}

export interface Frame {
  overlay?(pass: GPURenderPassEncoder, frame: Frame): void;
  occlusion?: boolean;
  jitter?: readonly [number, number];
  resetHistory?: boolean;
  time?: number;
  clipPlane?: readonly [number, number, number, number];
  /** Linear per-view inputs for custom material programs, zero if omitted. */
  surfaceParams?: readonly [number, number, number, number];
  environment?: Partial<Environment>;
  width: number;
  height: number;
  /** WebGPU reverse Z, near 1 and far 0, including custom projections. */
  camera: {
    viewProjection: Float32Array;
    position: Vec3;
    /** For perspective cameras mapping the eye to (0,0,eyeDepth,0) before division. */
    eyeDepth?: number;
  };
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
  draw(
    depth: GPUTextureView,
    project?: GPUBindGroup,
    offset?: number,
    include?: (batch: Batch) => boolean,
  ): void;
}

export interface ShadowReceivers {
  readonly depth: GPUTexture;
  readonly camera: Frame["camera"];
  readonly light: Float32Array;
}

export interface ShadowPass {
  /** Align the light projection before any caster, receiver or screen pass consumes it. */
  alignProjection?(light: Float32Array): void;
  readonly resolution?: number;
  readonly defaultBias?: number;
  readonly screen?: ScreenBinding;
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly casterLayout?: GPUBindGroupLayout;
  record(frame: ShadowFrame): void;
  /** Gather page demand from the completed opaque depth buffer, before the feedback copy. */
  receivers?(encoder: GPUCommandEncoder, frame: ShadowReceivers): void;
  capture?(encoder: GPUCommandEncoder): void;
  abort?(): void;
  destroy?(): void;
}

export interface ShadowMap {
  /** Opt into filterShadow(uv, depth, worldNormal) for receiver-plane filtering. */
  readonly receiverNormal?: boolean;
  readonly wgsl: string;
  create(device: GPUDevice, memory?: Memory): ShadowPass;
}

export type LightFrame = Pick<Frame, "width" | "height" | "camera">;
export interface LightPass {
  screen?(): ScreenBinding;
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly wgsl: string;
  record(encoder: GPUCommandEncoder, frame: LightFrame): readonly GPUBindGroupEntry[];
  destroy(): void;
}

export interface LocalLights {
  create(device: GPUDevice, memory?: Memory): LightPass;
}

/** Evaluate sunTransmission(world) at receivers, optionally also within the mist. */
export interface SunFilter extends ScreenBinding {
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly screen?: ScreenBinding;
  check?(): void;
}

export interface Sky extends ScreenBinding {
  check?(): void;
}

/** Supplies worldIrradiance(world, normal) in linear units for the diffuse term. */
export interface Irradiance extends ScreenBinding {
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  check?(): void;
}

export interface IndirectLight {
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly wgsl: string;
  bindings(): readonly GPUBindGroupEntry[];
}

export type SurfaceProgram = (variant: Variant) => { functions?: string; body: string };

export interface RendererOptions {
  surfaceData?: boolean;
  indirect?: IndirectLight;
  irradiance?: Irradiance;
  sky?: Sky;
  sampleDepth?: boolean;
  occlusion?: boolean;
  motion?: boolean;
  lights?: LocalLights;
  shadow?: ShadowMap;
  sunFilter?: SunFilter;
  material?: MaterialBinding;
  memory?: Memory;
  shadowSize?: number;
  surfaceWGSL?: string | SurfaceProgram;
  skyWGSL?: string;
}
