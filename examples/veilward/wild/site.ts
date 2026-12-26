import type { Plant } from "@crystal/flora";
import type { Batch, Instance, Mesh, MeshData, Vec3 } from "@crystal/renderer";
export const variants = {
  pool: 750,
  foam: 751,
  mist: 752,
  ridge: 753,
  bluff: 754,
  shelf: 755,
  rock: 756,
  wood: 757,
};
export type Part = keyof typeof variants;
export type Row = Batch & { instances: Instance[]; revision: number };
export type Update = (eye: Vec3, time: number) => void;
export interface Site {
  plants: Plant[];
  add(part: Part, mesh: MeshData | Mesh, matrices?: Float32Array[]): Row;
}
