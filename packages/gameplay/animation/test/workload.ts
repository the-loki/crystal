import { loadGLB, type SkinBackend } from "@crystal/gltf";
import { gpuSkin } from "@crystal/gltf/gpu";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { rig } from "../../../content/gltf/test/rig.ts";

function workload(count: number) {
  const f = rig();
  const positions = new Float32Array(count * 3),
    normals = new Float32Array(count * 3);
  const joints = new Uint8Array(count * 4),
    weights = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = i % 3 === 1 ? 1 : -1;
    positions[i * 3 + 1] = i % 3 === 2 ? 1 : -1;
    normals[i * 3 + 2] = 1;
    for (let j = 0; j < 4; j++) {
      joints[i * 4 + j] = (i + j) % 64;
      weights[i * 4 + j] = j < 3 ? 64 : 63;
    }
  }
  const POSITION = f.field("VEC3", 3, positions);
  Object.assign(f.accessors[POSITION], { min: [-1, -1, 0], max: [1, 1, 0] });
  f.primitives[0] = {
    attributes: {
      POSITION,
      NORMAL: f.field("VEC3", 3, normals),
      JOINTS_0: f.field("VEC4", 4, joints),
      WEIGHTS_0: f.field("VEC4", 4, weights, true),
    },
  };
  const other = Array.from({ length: 62 }, () => f.nodes.push({}) - 1);
  f.nodes[1].children = other;
  f.skin.joints = [0, 1, ...other];
  delete f.skin.inverseBindMatrices;
  return f.build();
}

async function measure(
  device: GPUDevice,
  bytes: Uint8Array,
  count: number,
  skinning?: SkinBackend,
) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const initial = memory.status();
  try {
    const model = await loadGLB(bytes, { device, memory, renderer, ...(skinning && { skinning }) });
    const active = memory.status();
    try {
      const samples: number[] = [],
        complete: number[] = [];
      for (let run = 0; run < 7; run++) {
        const start = performance.now();
        for (let i = 0; i < 8; i++) model.sample(1, i / 8);
        const submitted = performance.now();
        await device.queue.onSubmittedWorkDone();
        if (run < 2) continue;
        samples.push((submitted - start) / 8);
        complete.push((performance.now() - start) / 8);
      }
      const median = (times: number[]) => times.sort((a, b) => a - b)[2].toFixed(3);
      const ram = active.ram.used - initial.ram.used,
        vram = active.vram.used - initial.vram.used;
      if (
        active.ram.used !== memory.status().ram.used ||
        active.vram.used !== memory.status().vram.used
      )
        throw Error("Skinning budget grew over time");
      if (Number(model.batches[0].mesh.revision) < 55)
        throw Error("Repeated pose updates did not reach the mesh");
      console.log(
        "Skinning",
        count,
        skinning ? "GPU" : "CPU",
        "submit ms",
        median(samples),
        "through queue idle ms",
        median(complete),
        "bytes RAM",
        ram,
        "VRAM",
        vram,
      );
    } finally {
      model.destroy();
    }
  } finally {
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  if (memory.status().count) throw Error("Skinning workload leaked a reservation");
}

export async function checkSkinWorkload(device: GPUDevice) {
  for (const vertices of [3000, 30000, 120000]) {
    const bytes = workload(vertices);
    await measure(device, bytes, vertices);
    await measure(device, bytes, vertices, gpuSkin);
  }
}
