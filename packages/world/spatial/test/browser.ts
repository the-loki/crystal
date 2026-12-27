import { World } from "@crystal/core";
import { bake, box, lookAt, multiply, orthographic, transform } from "@crystal/geometry";
import { loadGLB } from "@crystal/gltf";
import { type Batch, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { fixture } from "../../../content/gltf/test/fixture.ts";
import { Spatial, spawn } from "../src/index.ts";

function verify(ok: unknown, label: string): asserts ok {
  if (!ok) throw Error(`Spatial test: ${label}`);
}

async function probe(device: GPUDevice, renderer: Renderer, batches: readonly Batch[], x = 32) {
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pixel = device.createBuffer({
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
      batches,
      width: 64,
      height: 64,
      msaa: false,
      shadows: false,
      camera: { position: [0, 0, 2], viewProjection },
      environment: {
        sunDirection: [-0.2, 0.2, 1],
        sunColor: [1, 1, 1],
        ambient: [0.4, 0.4, 0.4],
        skyTop: [0, 0, 0],
        skyHorizon: [0, 0, 0],
        fogDensity: 0,
      },
    });
    encoder.copyTextureToBuffer(
      { texture: target, origin: [x, 32, 0] },
      { buffer: pixel, bytesPerRow: 256 },
      [1, 1, 1],
    );
    device.queue.submit([encoder.finish()]);
    await pixel.mapAsync(GPUMapMode.READ);
    const red = new Uint8Array(pixel.getMappedRange())[0];
    return { red, ...(await renderer.readStats()) };
  } finally {
    pixel.destroy();
    target.destroy();
  }
}

async function compareNormals(device: GPUDevice, renderer: Renderer, scene: Spatial, world: World) {
  const cube = box();
  const mesh = renderer.createMesh(cube);
  const root = spawn(world, {
    position: [-0.2, 0, 0],
    rotation: [0, 0.22, 0],
    scale: [1.3, 0.7, 0.45],
  });
  const child = spawn(
    world,
    { parent: root, position: [0.16, 0, 0], rotation: [0.1, 0.6, 0.2] },
    { mesh },
  );
  const far = spawn(world, { parent: root, position: [8, 0, 0] }, { mesh });
  try {
    const first = await probe(device, renderer, scene.sync());
    verify(
      first.instances === 2 && first.visible === 1 && first.batches === 1,
      "transformed frustum",
    );
    verify(first.uploadedBytes > 0 && first.red > 20, "visible shaded cube");
    const next = await probe(device, renderer, scene.sync());
    verify(next.uploadedBytes === 0, "unchanged instances were uploaded again");
    const model = scene.matrix(child);
    verify(model, "missing child");
    const baked = renderer.createMesh(bake(cube, model));
    try {
      const reference = await probe(device, renderer, [
        { mesh: baked, instances: [{ model: transform() }] },
      ]);
      verify(Math.abs(reference.red - first.red) <= 2, "lighting changed after baking");
    } finally {
      baked.destroy();
    }
  } finally {
    world.destroy(child);
    world.destroy(far);
    world.destroy(root);
    scene.sync();
    mesh.destroy();
  }
}

async function animate(
  device: GPUDevice,
  renderer: Renderer,
  scene: Spatial,
  world: World,
  memory: Memory,
) {
  const f = fixture();
  f.doc.animations = [
    {
      samplers: [{ input: 5, output: 6 }],
      channels: [{ sampler: 0, target: { node: 0, path: "translation" } }],
    },
  ];
  const model = await loadGLB(f.build(), { device, renderer, memory });
  const id = spawn(world, {}, model);
  const copy = spawn(world, { position: [4, 0, 0] }, model);
  try {
    const initial = await probe(device, renderer, scene.sync(), 40);
    verify(
      initial.batches === 1 && initial.instances === 4 && initial.visible === 2,
      "shared GLB mesh",
    );
    const still = await probe(device, renderer, scene.sync(), 40);
    verify(still.uploadedBytes === 0 && initial.red > 20, "unchanged GLB");
    model.sample(0, 1);
    const moved = await probe(device, renderer, scene.sync(), 40);
    verify(moved.uploadedBytes > 0 && moved.red < initial.red / 3, "animated GLB did not move");
    model.reset();
    const restored = await probe(device, renderer, scene.sync(), 40);
    verify(restored.uploadedBytes > 0 && restored.red === initial.red, "reset GLB did not return");
  } finally {
    world.destroy(id);
    world.destroy(copy);
    scene.sync();
    model.destroy();
  }
}

export async function checkSpatial(device: GPUDevice) {
  const memory = new Memory(),
    world = new World();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 64 });
  const scene = new Spatial(world, { memory });
  try {
    await compareNormals(device, renderer, scene, world);
    await animate(device, renderer, scene, world, memory);
  } finally {
    scene.dispose();
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  verify(memory.status().count === 0, "scene retained allocations");
}
