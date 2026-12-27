/// <reference lib="es2025.float16" />
import { Game } from "@crystal/core";
import { box, lookAt, multiply, orthographic, transform } from "@crystal/geometry";
import { loadGLB, type SkinBackend } from "@crystal/gltf";
import { type Batch, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { VirtualShadows } from "@crystal/shadows";
import { rig } from "../../../content/gltf/test/rig.ts";
import { type AnimationInput, animation, animationSystem, player } from "../src/index.ts";

function check(ok: unknown, label: string): asserts ok {
  if (!ok) throw Error(label);
}
const size = 96;

async function fixture() {
  const canvas = new OffscreenCanvas(1, 1),
    ctx = canvas.getContext("2d");
  check(ctx, "Missing image encoder");
  ctx.fillStyle = "#ff8080";
  ctx.fillRect(0, 0, 1, 1);
  const png = await canvas.convertToBlob();
  const f = rig(new Uint8Array(await png.arrayBuffer()));
  delete f.pbr.baseColorTexture;
  f.doc.materials = [
    { pbrMetallicRoughness: f.pbr, normalTexture: { index: 0 }, alphaMode: "MASK" },
  ];
  f.bytes[27] = 200;
  return f.build();
}

function scene(device: GPUDevice, virtual: boolean) {
  const shadow = virtual
    ? new VirtualShadows({ pageSize: 128, maxLevel: 0, capacity: 1 })
    : undefined;
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    shadowSize: 128,
    ...(shadow && { shadow }),
    surfaceWGSL: "s.emission=4.0*abs(s.normal); s.albedo=vec3f(0);",
  });
  const ground: Batch = {
    mesh: renderer.createMesh(box([3, 3, 0.1])),
    instances: [{ model: transform([0, 0, -0.65]) }],
    revision: 0,
  };
  const target = device.createTexture({
    format: "rgba16float",
    size: [size, size],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const buffer = device.createBuffer({
    size: size * size * 8,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  async function frame(batches: Batch[]) {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      width: size,
      height: size,
      msaa: false,
      shadows: true,
      batches: [ground, ...batches],
      camera: {
        position: [0, 0, 2],
        viewProjection: multiply(orthographic(-1, 1, -1, 1, 0.1, 8), lookAt([0, 0, 2], [0, 0, 0])),
      },
      environment: {
        sunDirection: [1, 0, 1],
        sunColor: [2, 2, 2],
        ambient: [0, 0, 0],
        fogDensity: 0,
        shadowCenter: [0, 0, 0],
        shadowRadius: 2,
        shadowBias: 0.001,
      },
    });
    encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow: size * 8 }, [
      size,
      size,
    ]);
    device.queue.submit([encoder.finish()]);
    await shadow?.collect();
    await buffer.mapAsync(GPUMapMode.READ);
    const pixels = new Float16Array(buffer.getMappedRange().slice(0));
    buffer.unmap();
    return (x: number, y: number, channel = 0) =>
      pixels[
        4 * (size * Math.floor(((1 - y) * size) / 2) + Math.floor(((x + 1) * size) / 2)) + channel
      ];
  }
  return {
    renderer,
    memory,
    frame,
    shadow,
    async destroy() {
      buffer.destroy();
      target.destroy();
      renderer.destroy();
      await device.queue.onSubmittedWorkDone();
      check(!memory.status().count, "Animated renderer retained memory");
    },
  };
}

async function exercise(device: GPUDevice, virtual: boolean, skinning?: SkinBackend) {
  const w = scene(device, virtual),
    { memory, renderer } = w;
  const game = new Game<AnimationInput>({ hz: 4 });
  try {
    const model = await loadGLB(await fixture(), {
      device,
      renderer,
      memory,
      ...(skinning && { skinning }),
    });
    const batch = model.batches[0];
    batch.surface = "custom";
    const mesh = batch.mesh;
    const id = game.world.create();
    game.world.set(id, animation, player(model, { clip: "bend", loop: false }));
    game.use(animationSystem());
    try {
      const pose = await w.frame(model.batches);
      check(pose(0, 0.4) > 3.9, "Bind pose or tangent normal missing");
      await game.step(4);
      const bent = await w.frame(model.batches);
      check(mesh === batch.mesh && Number(mesh.revision) > 0, "Mesh not updated in place");
      check(
        bent(0, 0.4) < 2 && bent(0.66, 0.3, 1) > 3.4,
        "Skinned vertices or mapped tangents did not rotate",
      );
      check(bent(-0.6, 0.36) > pose(-0.6, 0.36) + 0.19, "Skinned shadow remained in the bind pose");
      await game.step(4);
      await w.frame(model.batches);
      if (w.shadow)
        check(w.shadow.stats().writes === 0, "Finished clip invalidated the shadow cache");
      game.send({ entity: id, change: { action: "play", clip: "slide", fade: 0.5 } });
      await game.step();
      const mixed = await w.frame(model.batches);
      check(mixed(0.5, 0, 1) > 1, "Blended frame did not rotate the tangent");
      await game.step();
      model.reset();
      const rest = await w.frame(model.batches);
      check(
        Math.abs(rest(-0.6, 0.36) - pose(-0.6, 0.36)) < 0.005,
        "Restoring the pose did not restore its shadow",
      );
    } finally {
      model.destroy();
    }
  } finally {
    await game.dispose();
    await w.destroy();
  }
}

export async function checkAnimationCPU(device: GPUDevice) {
  await exercise(device, false);
  await exercise(device, true);
}

import { gpuSkin } from "@crystal/gltf/gpu";

export async function checkAnimationGPU(device: GPUDevice) {
  await exercise(device, false, gpuSkin);
  await exercise(device, true, gpuSkin);
  const memory = new Memory(),
    renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  try {
    const available = memory.status().vram;
    const lease = memory.reserve("Other renderer", {
      vram: available.limit - available.used - 300,
    });
    let rejected = false;
    try {
      const model = await loadGLB(rig().build(), { device, renderer, memory, skinning: gpuSkin });
      model.destroy();
    } catch (error) {
      rejected = error instanceof Error && error.name === "BudgetError";
    } finally {
      lease.release();
    }
    check(rejected, "Compute skinning bypassed the VRAM budget");
    const model = await loadGLB(rig().build(), { device, renderer, memory, skinning: gpuSkin });
    try {
      const active = memory.status().vram.used;
      model.sample(1, 0.5);
      const revision = model.batches[0].mesh.revision;
      model.sample(1, 0.5);
      check(model.batches[0].mesh.revision === revision, "A repeated pose triggered a GPU update");
      for (let i = 0; i < 60; i++) model.sample(1, i / 60);
      check(memory.status().vram.used === active, "Successive poses grew the palette buffer");
    } finally {
      model.destroy();
      model.destroy();
    }
  } finally {
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(!memory.status().count, "Compute skinning retained a resource");
}
export { checkSkinWorkload } from "./workload.ts";
