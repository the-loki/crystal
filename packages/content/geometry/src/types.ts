import type { Vec3 } from "@crystal/math";

export type Color = Vec3 | readonly [number, number, number, number];
export type Paint = Color | ((u: number, v: number, position: Vec3) => Color);

export interface MeshData {
  vertices: Float32Array;
  indices: Uint32Array;
}

export interface MeshPart {
  mesh: MeshData;
  model?: Float32Array;
  color?: Color;
}
