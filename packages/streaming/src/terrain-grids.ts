import type { Renderer } from "@crystal/renderer";
import type { Memory, ResourceScope } from "@crystal/resources";
import type { TerrainField } from "./clipmap.ts";
import { ringPipeline } from "./clipmap-kernel.ts";
import { gridIndices } from "./rings.ts";

export type Builder = Pick<Renderer, "createDynamicMesh">;
interface Grids {
  field: TerrainField;
  segments: number;
  count: number;
  origin?: readonly [number, number];
  rings?: boolean;
  memory?: Memory;
}

const floats = 8;

function tiles(scope: ResourceScope, renderer: Builder, { segments, count, rings, memory }: Grids) {
  const vertices = (segments + 1) ** 2;
  const ram = vertices * 48 + segments ** 2 * (rings ? 10.5 : 6) * 4;
  const scratch = memory?.reserve("Terrain mesh staging", { ram });
  try {
    const data = new Float32Array(vertices * 12);
    const inner = gridIndices(segments, true);
    const ring = rings ? gridIndices(segments, false) : inner;
    return Array.from({ length: count }, (_, i) =>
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
  const ticket = memory?.reserve("Terrain grid transforms", { ram: size, vram: size });
  if (ticket) scope.defer(() => ticket.release(device.queue.onSubmittedWorkDone()));
  const buffer = scope.own(
    device.createBuffer({
      label: "Terrain grids",
      size,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    }),
  );
  return { stride, buffer, data: new Float32Array(size / 4) };
}

export function model(inset = 0) {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -inset, 0, 1]);
}

export function terrainGrids(
  scope: ResourceScope,
  device: GPUDevice,
  renderer: Builder,
  config: Grids,
) {
  const { field, count, memory, segments, origin = [0, 0] } = config;
  const [min, max] = field.bounds.map(Math.fround);
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max || !field.wgsl.trim())
    throw RangeError("Invalid terrain field");
  const { layout, pipeline } = ringPipeline(device, field, segments, origin);
  const meshes = tiles(scope, renderer, config);
  const { data, buffer, stride } = uniforms(scope, device, count, memory);
  const groups = meshes.map((mesh, index) =>
    device.createBindGroup({
      label: `Terrain grid ${index}`,
      layout,
      entries: [
        { binding: 0, resource: { buffer, offset: index * stride, size: floats * 4 } },
        { binding: 1, resource: { buffer: mesh.vertex } },
      ],
    }),
  );
  const groupsPerAxis = Math.ceil((segments + 1) / 8);
  function place(index: number, pitch: number, x: number, z: number, fx = 0, fz = 0) {
    const parent = config.rings && index + 1 < count ? 1 : 0;
    data.set([x, z, fx, fz, pitch, parent, min, max], (index * stride) / 4);
    const reach = segments / 2 + parent;
    const at = (cell: number, axis: number) =>
      Math.fround(origin[axis] + Math.fround(cell * pitch));
    meshes[index].invalidate(
      [at(x - reach, 0), min, at(z - reach, 1)],
      [at(x + reach, 0), max, at(z + reach, 1)],
    );
  }

  function dispatch(encoder: GPUCommandEncoder, ids: Iterable<number> = groups.keys()) {
    device.queue.writeBuffer(buffer, 0, data);
    const pass = encoder.beginComputePass({
      label: config.rings ? "Terrain clipmap" : "Terrain grids",
    });
    pass.setPipeline(pipeline);
    if (field.binding) pass.setBindGroup(1, field.binding.group);
    for (const index of ids) {
      pass.setBindGroup(0, groups[index]);
      pass.dispatchWorkgroups(groupsPerAxis, groupsPerAxis);
    }
    pass.end();
  }
  return { meshes, place, dispatch, bytes: buffer.size };
}
