/// <reference lib="es2025.float16" />
import { lookAt, multiply, orthographic } from "@crystal/geometry";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { loadGLB } from "../src/index.ts";
import { fixture } from "./fixture.ts";

function verify(ok: unknown, label: string): asserts ok {
  if (!ok) throw Error(`GLB test: ${label}`);
}

async function modelBytes(type: string) {
  const source = new OffscreenCanvas(2, 2);
  const context = source.getContext("2d");
  if (!context) throw Error("Missing image encoder");
  context.fillStyle = "#00ff00";
  context.fillRect(0, 0, 2, 2);
  const blob = await source.convertToBlob({ type, quality: 1 });
  verify(blob.type === type, "image media type");
  const f = fixture(new Uint8Array(await blob.arrayBuffer()), type);
  f.primitives.push({ ...f.primitives[0] });
  f.doc.animations = [
    {
      samplers: [{ input: 5, output: 6 }],
      channels: [{ sampler: 0, target: { node: 0, path: "translation" } }],
    },
  ];
  return f.build();
}

async function draw(
  device: GPUDevice,
  renderer: Renderer,
  model: Awaited<ReturnType<typeof loadGLB>>,
) {
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const buffer = device.createBuffer({
    size: 256,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  try {
    const encoder = device.createCommandEncoder();
    const viewProjection = multiply(
      orthographic(-1, 1, -1, 1, 0.1, 10),
      lookAt([0, 0, 2], [0, 0, 0]),
    );
    renderer.render(encoder, target.createView(), {
      width: 64,
      height: 64,
      camera: { viewProjection, position: [0, 0, 2] },
      batches: model.batches,
      msaa: false,
      shadows: false,
      environment: {
        sunColor: [0, 0, 0],
        ambient: [1, 1, 1],
        skyHorizon: [0, 0, 0],
        skyTop: [0, 0, 0],
        fogDensity: 0,
      },
    });
    encoder.copyTextureToBuffer(
      { texture: target, origin: [40, 32, 0] },
      { buffer, bytesPerRow: 256 },
      [1, 1, 1],
    );
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const [r, g, b] = new Uint8Array(buffer.getMappedRange());
    verify(g > 110 && g > r * 2 && g > b * 2, "base color was not sampled");
  } finally {
    buffer.destroy();
    target.destroy();
  }
}

async function verifyFailedUpload(device: GPUDevice, renderer: Renderer, memory: Memory) {
  const bytes = await modelBytes("image/png");
  const before = memory.status().count;
  const cap = memory.status().vram;
  const remaining = cap.limit - cap.used - 156;
  const lease = memory.reserve("temporary scene", { vram: remaining });
  let rejected = false;
  try {
    const model = await loadGLB(bytes, { renderer, device, memory });
    model.destroy();
  } catch (error) {
    rejected = error instanceof Error && error.name === "BudgetError";
  } finally {
    lease.release();
  }
  await device.queue.onSubmittedWorkDone();
  verify(rejected && before === memory.status().count, "texture budget failure leaked a mesh");
}

export async function checkGLTF(device: GPUDevice) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 64 });
  try {
    await verifyFailedUpload(device, renderer, memory);
    for (const type of ["image/png", "image/jpeg"]) {
      const bytes = await modelBytes(type);
      const before = memory.status().vram.used;
      const model = await loadGLB(bytes, { renderer, device, memory });
      try {
        verify(
          model.batches.length === 2 &&
            model.batches[0].mesh === model.batches[1].mesh &&
            model.batches[0].albedoMap === model.batches[1].albedoMap &&
            model.batches[0].instances.length === 2,
          "instances did not share a mesh",
        );
        verify(
          memory.status().vram.used - before === 3 * 48 + 12 + 16,
          "unexpected mesh or image upload",
        );
        await draw(device, renderer, model);
        model.sample(0, 1);
        verify(model.batches[0].instances[0].model[12] > 0.79, "motion did not propagate");
        model.reset();
        await draw(device, renderer, model);
      } finally {
        model.destroy();
        model.destroy();
      }
      await device.queue.onSubmittedWorkDone();
    }
  } finally {
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  verify(!memory.status().count, "retained GPU allocations");
}

export async function checkPBRImport(device: GPUDevice) {
  const memory = new Memory(),
    renderer = new Renderer(device, "rgba16float", {
      memory,
      shadowSize: 32,
      surfaceWGSL: "s.emission=vec3f(s.emission.r,s.roughness,s.metallic);",
    });
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pixel = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  try {
    const image = new OffscreenCanvas(1, 1),
      context = image.getContext("2d");
    verify(context, "missing image canvas");
    context.fillStyle = "#808040";
    context.fillRect(0, 0, 1, 1);
    const f = fixture(new Uint8Array(await (await image.convertToBlob()).arrayBuffer()));
    f.pbr.metallicRoughnessTexture = { index: 0 };
    f.doc.materials = [
      {
        pbrMetallicRoughness: f.pbr,
        alphaMode: "MASK",
        emissiveFactor: [1, 1, 1],
        occlusionTexture: { index: 0 },
        emissiveTexture: { index: 0 },
        extensions: { KHR_materials_emissive_strength: { emissiveStrength: 8 } },
      },
    ];
    f.primitives.push({ ...f.primitives[0] });
    const before = memory.status().vram;
    const cap = memory.reserve("Other resources", { vram: before.limit - before.used - 160 });
    const failed = await loadGLB(f.build(), { renderer, memory, device }).then(
      (model) => {
        model.destroy();
        return false;
      },
      (e) => e.name === "BudgetError",
    );
    cap.release();
    await device.queue.onSubmittedWorkDone();
    verify(
      failed && memory.status().vram.used === before.used,
      "material allocation rollback failed",
    );
    const model = await loadGLB(f.build(), { renderer, memory, device });
    try {
      const [a, b] = model.batches;
      verify(a.pbr?.masked && a.pbr === b.pbr, "material not shared");
      verify(
        memory.status().vram.used - before.used === 156 + 4 + 48,
        "duplicate GPU upload for one image",
      );
      a.surface = "custom";
      const encoder = device.createCommandEncoder();
      renderer.render(encoder, target.createView(), {
        width: 64,
        height: 64,
        msaa: false,
        shadows: false,
        camera: {
          viewProjection: multiply(
            orthographic(-1, 1, -1, 1, 0.1, 10),
            lookAt([0, 0, 2], [0, 0, 0]),
          ),
          position: [0, 0, 2],
        },
        environment: {
          ambient: [0, 0, 0],
          sunColor: [0, 0, 0],
          skyHorizon: [0, 0, 0],
          skyTop: [0, 0, 0],
          fogDensity: 0,
        },
        batches: [a],
      });
      encoder.copyTextureToBuffer(
        { texture: target, origin: [40, 32, 0] },
        { buffer: pixel },
        [1, 1],
      );
      device.queue.submit([encoder.finish()]);
      await pixel.mapAsync(GPUMapMode.READ);
      const [r, g, bValue] = new Float16Array(pixel.getMappedRange());
      pixel.unmap();
      verify(
        Math.abs(r - 8 * ((128 / 255 + 0.055) / 1.055) ** 2.4) < 0.02,
        "emissive data not decoded as sRGB",
      );
      verify(
        Math.abs(g - (0.6 * 128) / 255) < 0.001 && Math.abs(bValue - (0.1 * 64) / 255) < 0.001,
        "ORM decoded as color",
      );
    } finally {
      model.destroy();
    }
  } finally {
    target.destroy();
    pixel.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    verify(memory.status().count === 0, "material leaked after GLB unload");
  }
}

export async function checkPBRAttributeBudget(device: GPUDevice) {
  const memory = new Memory(),
    renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const f = fixture();
  f.bytes[27] = 128;
  const before = memory.usage().vram.used;
  const model = await loadGLB(f.build(), { memory, device, renderer });
  try {
    verify(
      memory.usage().vram.used - before === 156,
      "opaque GLB retained unused alpha attributes",
    );
  } finally {
    model.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  f.doc.materials = [{ alphaMode: "BLEND" }];
  const pane = await loadGLB(f.build(), { memory, device, renderer });
  try {
    const [batch] = pane.batches;
    verify(
      batch.transparent && batch.pbr && !batch.pbr.masked,
      "BLEND did not select transparent rendering",
    );
    verify(memory.usage().vram.used - before === 156 + 60 + 48, "BLEND stripped vertex opacity");
  } finally {
    pane.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  f.doc.materials = [{}, { alphaMode: "MASK" }];
  f.primitives.push({ ...f.primitives[0], material: 1 });
  const mixed = await loadGLB(f.build(), { memory, device, renderer });
  try {
    verify(
      mixed.batches[0].mesh === mixed.batches[1].mesh,
      "mixed opaque and masked materials duplicated geometry",
    );
    verify(
      memory.usage().vram.used - before === 156 + 60 + 48,
      "mask attributes were dropped or duplicated",
    );
  } finally {
    mixed.destroy();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    verify(memory.status().count === 0, "mask attributes retained after teardown");
  }
}
