import type { Memory } from "@crystal/resources";
import type { Frame, Mesh } from "../types.ts";
import type { Geometry } from "./mesh.ts";

/** Stable bindings for one batch, shared with its regular instance culling pass. */
export interface IndirectBindings {
  device: GPUDevice;
  memory?: Memory;
  capacity: number;
  shadowSize: number;
  frame: GPUBuffer;
  instances: GPUBuffer;
  visible: GPUBuffer;
  draw: GPUBuffer;
}

/** Current frame's conservative depth test. Bind group 1 is only valid for this call. */
export interface IndirectOcclusion {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly wgsl: string;
}
export interface IndirectDraw {
  readonly records: GPUBuffer;
  readonly heap: GPUBuffer;
  /** Two non-indexed indirect draws, camera then sun. */
  readonly args: GPUBuffer;
  record(
    encoder: GPUCommandEncoder,
    frame: Frame,
    batchIndex: number,
    occlusion?: IndirectOcclusion,
  ): void;
  destroy(): void;
}

/** A device-owned vertex source. The same mesh can be bound to several views. */
export interface IndirectMesh extends Mesh {
  readonly revision: number;
  /** Object-space center and half extents, each padded to four numbers. */
  readonly bounds: readonly number[];
  readonly extra: boolean;
  usableOn(device: GPUDevice): boolean;
  /** Generates the pullInstance and pullVertex WGSL functions. Shared by identity. */
  pull(attributes: boolean): string;
  bind(bindings: IndirectBindings): IndirectDraw;
}

export type Drawable = Geometry | IndirectMesh;

export function indirect(mesh: Mesh): mesh is IndirectMesh {
  return "pull" in mesh;
}
