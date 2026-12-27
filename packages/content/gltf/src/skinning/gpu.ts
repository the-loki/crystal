import type { Optional } from "@crystal/core";
import type { DynamicMesh, MeshData } from "@crystal/renderer";
import { check } from "../check.ts";
import type { Rig, SkinData } from "../decode/skin.ts";
import type { SkinBackend } from "./backend.ts";
import { jointBounds, poseBounds } from "./bounds.ts";
import { pipeline } from "./shader.ts";

function pack(source: GPUBuffer, { vertices, tangents }: MeshData, { joints, weights }: SkinData) {
  const mapped = source.getMappedRange();
  const floats = new Float32Array(mapped),
    words = new Uint32Array(mapped);
  const stride = tangents ? 16 : 12;
  for (let i = 0, k = 0, v = 0; i < vertices.length; i += 12, k += 4, v += stride) {
    for (let j = 0; j < 3; j++) {
      floats[v + j] = vertices[i + j];
      floats[v + j + 4] = vertices[i + j + 3];
    }
    words[v + 3] = joints[k] | (joints[k + 1] << 16);
    words[v + 7] = joints[k + 2] | (joints[k + 3] << 16);
    for (let j = 0; j < 4; j++) {
      floats[v + 8 + j] = weights[k + j];
      if (tangents) floats[v + 12 + j] = tangents[k + j];
    }
  }
  source.unmap();
}

interface Dispatch {
  mesh: DynamicMesh;
  device: GPUDevice;
  count: number;
  matrices: GPUBuffer;
  rig: Rig;
  bounds: Float32Array;
  group: GPUBindGroup;
  program: GPUComputePipeline;
}

function dispatch(job: Dispatch) {
  const { device, rig, mesh } = job;
  mesh.invalidate(...poseBounds(job.bounds, rig.palette));
  const encoder = device.createCommandEncoder({ label: "GLB pose" });
  const pass = encoder.beginComputePass({ label: "GLB skinning" });
  pass.setPipeline(job.program);
  pass.setBindGroup(0, job.group);
  pass.dispatchWorkgroups(job.count);
  pass.end();
  device.queue.writeBuffer(job.matrices, 0, rig.palette);
  device.queue.submit([encoder.finish()]);
}

function buffers(device: GPUDevice, mapped: number, bytes: number) {
  const source = device.createBuffer({
    label: "GLB bind vertices",
    size: mapped,
    usage: GPUBufferUsage.STORAGE,
    mappedAtCreation: true,
  });
  try {
    const matrices = device.createBuffer({
      label: "GLB joint matrices",
      size: bytes,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    return { source, matrices };
  } catch (error) {
    source.destroy();
    throw error;
  }
}

export const gpuSkin: SkinBackend = (data, skin, { device, memory, createMesh }) => {
  const tangents = Boolean(data.tangents),
    vertices = data.vertices.length / 12,
    count = Math.ceil(vertices / 64);
  const bytes = skin.rig.palette.byteLength,
    sourceBytes = vertices * (tangents ? 64 : 48);
  const { limits } = device;
  check(
    count <= limits.maxComputeWorkgroupsPerDimension &&
      Math.max(sourceBytes, bytes) <=
        Math.min(limits.maxStorageBufferBindingSize, limits.maxBufferSize),
    "skin exceeds compute buffer limits",
  );
  check(
    limits.maxStorageBuffersPerShaderStage >= (tangents ? 4 : 3),
    "insufficient storage bindings for skin",
  );
  const ticket = memory.reserve("GLB GPU skin", {
    ram: skin.rig.joints.length * 24,
    vram: bytes + sourceBytes,
  });
  let inputs: Optional<ReturnType<typeof buffers>>, mesh: Optional<DynamicMesh>;
  function destroy() {
    mesh?.destroy();
    inputs?.source.destroy();
    inputs?.matrices.destroy();
    ticket.release(inputs ? device.queue.onSubmittedWorkDone() : undefined);
  }
  try {
    inputs = buffers(device, sourceBytes, bytes);
    const { source, matrices } = inputs;
    pack(source, data, skin);
    mesh = createMesh(data, "storage");
    const program = pipeline(device, tangents);
    const bindings = [source, matrices, mesh.vertex];
    if (tangents && mesh.extra) bindings.push(mesh.extra);
    const group = device.createBindGroup({
      layout: program.getBindGroupLayout(0),
      entries: bindings.map((buffer, binding) => ({ binding, resource: { buffer } })),
    });
    const job = {
      mesh,
      device,
      count,
      matrices,
      group,
      program,
      rig: skin.rig,
      bounds: jointBounds(data.vertices, skin),
    };
    dispatch(job);
    return { mesh, update: () => dispatch(job), destroy };
  } catch (error) {
    destroy();
    throw error;
  }
};
