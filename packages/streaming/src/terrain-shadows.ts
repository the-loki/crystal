import { onFrameAbort } from "@crystal/gpu";
import type { Batch, DynamicMesh } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import type { TerrainField } from "./clipmap.ts";
import { ringLayout } from "./rings.ts";
import { type Builder, model, terrainGrids } from "./terrain-grids.ts";

export interface TerrainShadowOptions {
  field: TerrainField;
  memory?: Memory;
  /** Minimum world X and Z. Defaults to a square centered on the origin. */
  origin?: readonly [number, number];
  /** Number of independently refreshed tiles per axis. */
  tiles?: number;
  /** Cells per tile edge. */
  segments?: number;
  /** World units between two samples. */
  spacing?: number;
  /** Lower the proxy by this many units to keep coarse triangles below the visible surface. */
  inset?: number;
}

type Bounds = readonly [number, number, number, number];

export interface TerrainShadows {
  readonly meshes: readonly DynamicMesh[];
  update(encoder: GPUCommandEncoder): readonly Batch[];
  /** Refresh tiles touching [minX, minZ, maxX, maxZ]. Omit bounds to refresh the entire grid. */
  invalidate(bounds?: Bounds): void;
  tile(index: number): {
    index: number;
    origin: readonly [number, number];
    span: number;
    dirty: boolean;
  };
  stats(): Required<Omit<TerrainShadowOptions, "field" | "memory">> & {
    span: number;
    triangles: number;
    builds: number;
    dirty: number;
    closed: boolean;
    ram: number;
    vram: number;
  };
  destroy(): void;
}

function layout({
  tiles = 8,
  segments = 64,
  spacing = 64,
  inset = 0,
  origin,
}: TerrainShadowOptions) {
  if (!Number.isSafeInteger(tiles) || tiles < 1 || tiles > 32)
    throw RangeError("Expected 1 to 32 terrain shadow tiles per edge");
  const grid = ringLayout({ levels: 1, segments, spacing });
  const span = tiles * grid.span;
  const [x, z] = (origin ?? [-span * 0.5, -span * 0.5]).map(Math.fround);
  const pitch = grid.steps[0];
  const limit = 2 ** 22 * pitch;
  if (!(Math.max(Math.abs(x), Math.abs(z), Math.abs(x + span), Math.abs(z + span)) < limit))
    throw RangeError("Invalid terrain shadow origin or span");
  if (!(inset >= 0) || !Number.isFinite(Math.fround(inset)))
    throw RangeError("Invalid terrain shadow inset");
  const count = tiles * tiles;
  const triangles = grid.triangles * count;
  const bytes = grid.vertices * 48 * count + triangles * 12;
  return {
    tiles,
    count,
    segments,
    spacing: pitch,
    inset,
    origin: [x, z] as const,
    span,
    triangles,
    bytes,
  };
}

/** Fixed sun-depth geometry sharing the visible clipmap's terrain source. */
export function createTerrainShadows(
  device: GPUDevice,
  renderer: Builder,
  options: TerrainShadowOptions,
): TerrainShadows {
  const { tiles, count, segments, spacing, inset, origin, span, triangles, bytes } =
    layout(options);
  const tileSpan = spacing * segments;
  return ResourceScope.build((scope) => {
    const grids = terrainGrids(scope, device, renderer, { ...options, count, segments, origin });
    const ticket = options.memory?.reserve("Terrain shadow transform", { ram: 64 });
    if (ticket) scope.defer(() => ticket.release());
    const transform = model(inset);
    const batches: Batch[] = grids.meshes.map((mesh) => ({
      mesh,
      instances: [{ model: transform }],
      revision: 0,
      shadowOnly: true,
    }));
    const pending = new Set(batches.keys());
    let closed = false,
      builds = 0;
    scope.defer(() => {
      closed = true;
      pending.clear();
    });
    function active() {
      if (closed) throw Error("Terrain shadows released");
    }
    function tile(index: number) {
      active();
      if (!Number.isSafeInteger(index) || index < 0 || index >= count)
        throw RangeError("Invalid terrain shadow tile");
      const x = origin[0] + (index % tiles) * tileSpan;
      const z = origin[1] + Math.floor(index / tiles) * tileSpan;
      return { index, origin: [x, z] as const, span: tileSpan, dirty: pending.has(index) };
    }
    function invalidate(bounds?: Bounds) {
      active();
      if (
        bounds &&
        (bounds.length !== 4 ||
          !bounds.every(Number.isFinite) ||
          bounds[0] > bounds[2] ||
          bounds[1] > bounds[3])
      )
        throw RangeError("Invalid terrain edit bounds");
      for (let i = 0; i < count; i++) {
        if (bounds) {
          const [x, z] = tile(i).origin;
          if (
            x > bounds[2] ||
            x + tileSpan < bounds[0] ||
            z > bounds[3] ||
            z + tileSpan < bounds[1]
          )
            continue;
        }
        pending.add(i);
      }
    }
    function update(encoder: GPUCommandEncoder): readonly Batch[] {
      active();
      if (!pending.size) return batches;
      const work = [...pending];
      for (const index of work) {
        const x = ((index % tiles) + 0.5) * segments;
        const z = (Math.floor(index / tiles) + 0.5) * segments;
        grids.place(index, spacing, x, z);
      }
      grids.dispatch(encoder, work);
      builds += work.length;
      pending.clear();
      onFrameAbort(encoder, () => {
        if (!closed) for (const index of work) pending.add(index);
      });
      return batches;
    }
    function stats() {
      return {
        tiles,
        segments,
        spacing,
        inset,
        origin: [...origin] as const,
        span,
        triangles,
        builds,
        dirty: pending.size,
        closed,
        vram: bytes + grids.bytes,
        ram: grids.bytes + transform.byteLength,
      };
    }
    return { meshes: grids.meshes, update, tile, stats, invalidate };
  });
}
