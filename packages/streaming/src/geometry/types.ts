import type { Batch, Instance, MeshData, Renderer, SurfaceKind, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";

export interface Cluster {
  readonly id: string;
  readonly depth: number;
  readonly min: Vec3;
  readonly max: Vec3;
  readonly error: number;
  readonly bytes: number;
  children(): readonly Cluster[];
}

export interface GeometrySource {
  root: Cluster;
  initial: MeshData;
  load(cluster: Cluster, signal: AbortSignal): Promise<MeshData>;
}

export interface Terrain {
  center: readonly [number, number];
  size: number;
  height: (x: number, z: number) => number;
  color?: (x: number, y: number, z: number, normal: Vec3) => Vec3;
  segments?: number;
  skirt?: number;
  maxDepth?: number;
  rootError?: number;
}

export interface View {
  position: Vec3;
  height: number;
  fovY: number;
  viewProjection?: Float32Array;
  errorPixels?: number;
}

export interface StreamLimits {
  maxBytes?: number;
  maxLoads?: number;
}

export interface StreamOptions extends StreamLimits {
  memory?: Memory;
  instance?: Omit<Instance, "motionId">;
  batch?: Omit<Batch, "mesh" | "instances" | "revision" | "surface">;
  surface?: SurfaceKind;
}

export type MeshFactory = Pick<Renderer, "createMesh">;
