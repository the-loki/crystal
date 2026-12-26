import { onFrameAbort } from "@crystal/gpu";
import type { Batch, DynamicMesh, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { type RingOptions, ringLayout, ringOrigin } from "./rings.ts";
import { type Builder, model, terrainGrids } from "./terrain-grids.ts";

export interface TerrainField {
  /** Lower and upper elevation in local metres. */
  readonly bounds: readonly [number, number];
  /** Define fn terrain(p:vec2f, pitch:f32) -> TerrainPoint. */
  readonly wgsl: string;
  readonly binding?: { layout: GPUBindGroupLayout; group: GPUBindGroup };
}
export interface ClipmapOptions extends RingOptions {
  field: TerrainField;
  memory?: Memory;
  batch?: Omit<Batch, "mesh" | "instances" | "revision">;
}

export interface TerrainClipmap {
  readonly meshes: readonly DynamicMesh[];
  update(encoder: GPUCommandEncoder, position: Vec3): readonly Batch[];
  stats(): Required<RingOptions> & {
    span: number;
    triangles: number;
    updates: number;
    vram: number;
    dirty: boolean;
    closed: boolean;
  };
  ring(level: number): {
    level: number;
    spacing: number;
    span: number;
    origin: readonly [number, number];
  };
  invalidate(): void;
  destroy(): void;
}

/** One independently positioned clipmap per camera. Record once before consuming its batches. */
export function createClipmap(
  device: GPUDevice,
  renderer: Builder,
  options: ClipmapOptions,
): TerrainClipmap {
  const config = ringLayout(options);
  const { steps, segments, triangles, span, vertices } = config;
  const { batch } = options;
  return ResourceScope.build((scope) => {
    const grids = terrainGrids(scope, device, renderer, {
      ...options,
      segments,
      count: steps.length,
      rings: steps.length > 1,
    });
    const { meshes } = grids;
    const batches: Batch[] = meshes.map((mesh) => ({
      ...batch,
      mesh,
      instances: [{ model: model() }],
      revision: 0,
    }));
    const vram = vertices * 48 * steps.length + triangles * 12 + grids.bytes;
    let updates = 0,
      dirty = true,
      closed = false;
    let camera: Vec3 = [0, 0, 0];
    scope.defer(() => {
      closed = true;
    });
    function active() {
      if (closed) throw Error("Terrain clipmap released");
    }
    function ring(level: number) {
      active();
      if (!Number.isInteger(level) || level < 0 || level >= steps.length)
        throw RangeError("Unknown clipmap level");
      const spacing = steps[level];
      return { level, spacing, span: segments * spacing, origin: ringOrigin(camera, spacing) };
    }
    function move() {
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        const [x, z] = ringOrigin(camera, step);
        const ix = Math.round(x / step),
          iz = Math.round(z / step);
        grids.place(i, step, ix, iz, camera[0] / step - ix, camera[2] / step - iz);
      }
    }
    function update(encoder: GPUCommandEncoder, position: Vec3) {
      active();
      const x = Math.fround(position[0]),
        z = Math.fround(position[2]);
      if (!dirty && x === camera[0] && z === camera[2]) return batches;
      ringOrigin(position, steps[0]);
      camera = [x, 0, z];
      move();
      grids.dispatch(encoder);
      updates++;
      dirty = false;
      onFrameAbort(encoder, () => {
        dirty = true;
      });
      return batches;
    }
    function stats() {
      return {
        segments,
        levels: steps.length,
        spacing: steps[0],
        span,
        triangles,
        updates,
        vram,
        dirty,
        closed,
      };
    }
    function invalidate() {
      active();
      dirty = true;
    }
    return { meshes, update, stats, ring, invalidate };
  });
}
export { type HeightGrid, heightmap } from "./elevation.ts";
