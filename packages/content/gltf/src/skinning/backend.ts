import type { Mesh, MeshData, Renderer } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { SkinData } from "../decode/skin.ts";

export interface SkinTarget {
  device: GPUDevice;
  memory: Memory;
  createMesh: Renderer["createDynamicMesh"];
}

export interface Deformation {
  mesh: Mesh;
  update(): void;
  destroy(): void;
}

export type SkinBackend = (bind: MeshData, skin: SkinData, target: SkinTarget) => Deformation;
