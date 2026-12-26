import { GeometryStream } from "./stream.ts";
import { terrainSource } from "./terrain.ts";
import type { MeshFactory, StreamOptions, Terrain } from "./types.ts";

export type { Cluster, GeometrySource, StreamOptions, Terrain, View } from "./types.ts";
export { GeometryStream, terrainSource };

export function createTerrain(renderer: MeshFactory, options: Terrain & StreamOptions) {
  return new GeometryStream(renderer, terrainSource(options), options);
}
