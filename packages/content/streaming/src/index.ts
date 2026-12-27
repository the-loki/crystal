import { GeometryStream } from "./geometry/stream.ts";
import { terrainPages, terrainSource } from "./geometry/terrain.ts";
import type { MeshFactory, StreamOptions, Terrain } from "./geometry/types.ts";

export {
  type BlockOptions,
  type BlockPart,
  type BlockSource,
  createPackedCache,
  openBlocks,
  type PackedBytes,
  withPackedBytes,
} from "./archive/blocks.ts";
export { type CutOptions, openMeshCut } from "./archive/cut.ts";
export type { MeshManifest, MeshPage, MeshRange } from "./archive/format.ts";
export { type MeshReader, openMesh } from "./archive/mesh.ts";
export type {
  Cluster,
  GeometrySource,
  StreamLimits,
  StreamOptions,
  Terrain,
  View,
} from "./geometry/types.ts";
export { GeometryStream, terrainSource };

export function createTerrain(renderer: MeshFactory, options: Terrain & StreamOptions) {
  return new GeometryStream(renderer, terrainPages(options), options);
}
