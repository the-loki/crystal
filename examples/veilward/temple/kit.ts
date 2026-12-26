import type { Plant } from "@crystal/flora";
import type { MeshData, Vec3 } from "@crystal/geometry";
import type { Batch, Instance } from "@crystal/renderer";
export type Kind =
  | "floor"
  | "moss"
  | "blocks"
  | "bronze"
  | "roof"
  | "silk"
  | "falls"
  | "halo"
  | "slate"
  | "timber"
  | "leaves"
  | "paper";
export const types = {
  floor: 700,
  moss: 701,
  blocks: 702,
  bronze: 703,
  roof: 704,
  silk: 705,
  falls: 706,
  halo: 707,
  slate: 708,
  timber: 709,
  leaves: 710,
  paper: 711,
};
export interface Site {
  plants: Plant[];
  add(
    kind: Kind,
    model: MeshData,
    matrices?: Float32Array[],
  ): Batch & { instances: Instance[]; revision: number };
}
export type Update = (eye: Vec3, time: number, storm?: number, release?: Vec3) => void;
export function mapStone(data: MeshData, meters: number) {
  const v = data.vertices;
  for (let i = 0; i < v.length; i += 12) {
    const a = Math.abs(v[i + 3]),
      b = Math.abs(v[i + 4]),
      c = Math.abs(v[i + 5]);
    v[i + 6] = (a > c && a > b ? v[i + 2] : v[i]) / meters;
    v[i + 7] = (b > c && b > a ? v[i + 2] : -v[i + 1]) / meters;
  }
  return data;
}
