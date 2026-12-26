import { Assets } from "@crystal/assets";
import { Game } from "@crystal/core";
import { type LoadedGLB, loadGLB } from "@crystal/gltf";
import { Partition, source } from "@crystal/partition";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { fixture } from "../../gltf/test/fixture.ts";

function verify(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason);
}

function models(device: GPUDevice, renderer: Renderer, memory: Memory) {
  const assets = new Assets<LoadedGLB>({ memory });
  const data = fixture().build();
  return assets.register("gate", {
    staging: { ram: data.byteLength },
    load: () => loadGLB(data.slice(), { memory, renderer, device }),
    dispose(value) {
      value.destroy();
    },
  });
}

async function crossBoundary(assets: Assets<LoadedGLB>, memory: Memory) {
  const game = new Game();
  const meshes = new Set<unknown>();
  const cells = new Partition({
    memory,
    cellSize: 8,
    cells: [
      { id: "a", x: 0, z: 0 },
      { id: "b", x: 1, z: 0 },
    ],
    load: (_, signal) => assets.acquire("gate", signal),
    activate(_, lease) {
      meshes.add(lease.value.batches[0].mesh);
    },
    release(lease) {
      lease.release();
    },
  });
  game.world.set(game.world.create(), source, { x: 8, z: 2, target: "active", radius: 0 });
  game.use(cells);
  const before = memory.usage().vram.used;
  try {
    await game.step();
    await cells.settle();
    await game.step();
    verify(
      meshes.size === 1 && assets.stats().leases === 2,
      "Cells did not share the uploaded mesh",
    );
    verify(memory.usage().vram.used - before === 3 * 48 + 12, "Unexpected GPU mesh cost");
    game.world.singleton(source).x = 10;
    await game.step();
    verify(assets.stats().leases === 1, "First cell retained its lease");
    verify(memory.usage().vram.used - before === 3 * 48 + 12, "The second cell lost its mesh");
  } finally {
    await game.dispose();
  }
}

export async function checkSharedAssets(device: GPUDevice) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 64 });
  const assets = models(device, renderer, memory);
  const before = memory.status().count;
  try {
    await crossBoundary(assets, memory);
    await device.queue.onSubmittedWorkDone();
    verify(memory.status().count === before, "Unloading cells left resources pinned");
    const abort = new AbortController();
    const canceled = assets.acquire("gate", abort.signal).then(
      () => false,
      (error) => error.name === "AbortError",
    );
    await Promise.resolve();
    abort.abort();
    verify(await canceled, "Late upload survived cancellation");
    await assets.settle();
    await device.queue.onSubmittedWorkDone();
    verify(memory.status().count === before, "An orphaned GPU upload was not destroyed");
  } finally {
    assets.dispose();
    renderer.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  verify(memory.status().count === 0, "Shared model retained resources after teardown");
}

export async function checkPBRLeases(device: GPUDevice) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba8unorm", { memory, shadowSize: 32 });
  const initial = memory.usage().vram.used;
  const canvas = new OffscreenCanvas(1, 1);
  const ctx = canvas.getContext("2d");
  verify(ctx, "Missing asset texture canvas");
  ctx.fillRect(0, 0, 1, 1);
  const f = fixture(new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer()));
  f.doc.materials = [
    { pbrMetallicRoughness: f.pbr, normalTexture: { index: 0 }, alphaMode: "MASK" },
  ];
  const data = f.build();
  const assets = new Assets<LoadedGLB>({ memory }).register("leaf", {
    staging: { ram: data.byteLength },
    load: () => loadGLB(data.slice(), { device, memory, renderer }),
    dispose(model) {
      model.destroy();
    },
  });
  try {
    const [one, two] = await Promise.all([assets.acquire("leaf"), assets.acquire("leaf")]);
    const first = one.value.batches[0].pbr;
    verify(first?.masked && first === two.value.batches[0].pbr, "One asset produced two materials");
    one.release();
    verify(
      memory.usage().vram.used - initial === 156 + 4 + 48,
      "Shared lease released a live material",
    );
    two.release();
    await assets.settle();
    await device.queue.onSubmittedWorkDone();
    verify(memory.usage().vram.used === initial, "Releasing both leases retained the material");
  } finally {
    assets.dispose();
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    verify(memory.status().count === 0, "PBR asset leaked after teardown");
  }
}
