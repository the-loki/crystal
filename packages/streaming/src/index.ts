import { GeometryStream } from "./stream.ts";
import { terrainPages, terrainSource } from "./terrain.ts";
import type { MeshFactory, StreamOptions, Terrain } from "./types.ts";

export { type MeshReader, openMesh } from "./archive.ts";
export {
  type BlockOptions,
  type BlockPart,
  type BlockSource,
  createPackedCache,
  openBlocks,
  type PackedBytes,
  withPackedBytes,
} from "./blocks.ts";
export { type CutOptions, openMeshCut } from "./cut.ts";
export type { MeshManifest, MeshPage, MeshRange } from "./format.ts";
export type {
  Cluster,
  GeometrySource,
  StreamLimits,
  StreamOptions,
  Terrain,
  View,
} from "./types.ts";
export { GeometryStream, terrainSource };

export function createTerrain(renderer: MeshFactory, options: Terrain & StreamOptions) {
  return new GeometryStream(renderer, terrainPages(options), options);
}
