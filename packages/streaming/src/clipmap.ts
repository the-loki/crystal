import { onFrameAbort } from "@crystal/gpu";
import type { Batch, DynamicMesh, Renderer, Vec3 } from "@crystal/renderer";
import { type Memory, ResourceScope } from "@crystal/resources";
import { ringPipeline } from "./clipmap-kernel.ts";
import { gridIndices, type RingOptions, ringLayout, ringOrigin } from "./rings.ts";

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

type Layout = ReturnType<typeof ringLayout>;
type Builder = Pick<Renderer, "createDynamicMesh">;
const floats = 8;

function tiles(scope: ResourceScope, renderer: Builder, layout: Layout, memory?: Memory) {
  const { vertices, segments, steps } = layout;
  const ram = vertices * 48 + segments ** 2 * (steps.length === 1 ? 6 : 10.5) * 4;
  const scratch = memory?.reserve("Terrain mesh staging", { ram });
  try {
    const data = new Float32Array(vertices * 12);
    const inner = gridIndices(segments, true);
    const ring = steps.length > 1 ? gridIndices(segments, false) : inner;
    return steps.map((_, i) =>
      scope.own(
        renderer.createDynamicMesh({ vertices: data, indices: i ? ring : inner }, "storage"),
      ),
    );
  } finally {
    scratch?.release();
  }
}

function uniforms(scope: ResourceScope, device: GPUDevice, levels: number, memory?: Memory) {
  const stride = Math.max(floats * 4, device.limits.minUniformBufferOffsetAlignment);
  const size = stride * (levels - 1) + floats * 4;
  const ticket = memory?.reserve("Clipmap ring transforms", { ram: size, vram: size });
  if (ticket) scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
  const buffer = scope.own(
    device.createBuffer({
      label: "Terrain rings",
      size,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
  );
  return { stride, buffer, data: new Float32Array(size / 4) };
}

function model() {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

/** One independently positioned clipmap per camera. Record once before consuming its batches. */
export function createClipmap(
  device: GPUDevice,
  renderer: Builder,
  options: ClipmapOptions,
): TerrainClipmap {
  const config = ringLayout(options);
  const { steps, segments, triangles, span, vertices } = config;
  const { memory, field, batch } = options;
  const [min, max] = field.bounds.map(Math.fround);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max || !field.wgsl.trim())
    throw RangeError("Invalid terrain field");
  return ResourceScope.build((scope) => {
    const { layout, pipeline } = ringPipeline(device, field, segments);
    const meshes = tiles(scope, renderer, config, memory);
    const { data, buffer, stride } = uniforms(scope, device, steps.length, memory);
    const batches: Batch[] = meshes.map((mesh) => ({
      ...batch,
      mesh,
      instances: [{ model: model() }],
      revision: 0,
    }));
    const groups = meshes.map((mesh, index) =>
      device.createBindGroup({
        label: `Terrain level ${index}`,
        layout,
        entries: [
          { binding: 0, resource: { buffer, offset: index * stride, size: floats * 4 } },
          { binding: 1, resource: { buffer: mesh.vertex } },
        ],
      }),
    );
    const vram = vertices * 48 * steps.length + triangles * 12 + buffer.size;
    const groupsPerAxis = Math.ceil((segments + 1) / 8);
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
        data.set(
          [
            ix,
            iz,
            camera[0] / step - ix,
            camera[2] / step - iz,
            step,
            i + 1 === steps.length ? 0 : 1,
            min,
            max,
          ],
          (i * stride) / 4,
        );
        const limit = (segments / 2 + 1) * step;
        meshes[i].invalidate([x - limit, min, z - limit], [x + limit, max, z + limit]);
      }
      device.queue.writeBuffer(buffer, 0, data);
    }
    function update(encoder: GPUCommandEncoder, position: Vec3) {
      active();
      const x = Math.fround(position[0]),
        z = Math.fround(position[2]);
      if (!dirty && x === camera[0] && z === camera[2]) return batches;
      ringOrigin(position, steps[0]);
      camera = [x, 0, z];
      move();
      const pass = encoder.beginComputePass({ label: "Terrain clipmap" });
      pass.setPipeline(pipeline);
      if (field.binding) pass.setBindGroup(1, field.binding.group);
      for (const group of groups) {
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(groupsPerAxis, groupsPerAxis);
      }
      pass.end();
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
