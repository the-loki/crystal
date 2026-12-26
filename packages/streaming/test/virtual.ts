import { Catalog } from "@crystal/agent";
import { readPixels, submitCommands } from "@crystal/gpu";
import { type Frame, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import type { MeshManifest, MeshPage, MeshReader } from "@crystal/streaming";
import { virtualMeshOperations } from "@crystal/streaming/agent";
import { openVirtualMesh } from "@crystal/streaming/virtual";

function check(pass: boolean, message: string) {
  if (!pass) throw Error(message);
}
const matrix = (x = 0, sx = 1) =>
  new Float32Array([sx, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1]);
const instances = [{ model: matrix(9) }, { model: matrix(-0.5, 0.5) }, { model: matrix(0.5, 0.5) }];
const camera = { viewProjection: matrix(), position: [0, 0, 1] as const };

export function poster(splitLeft = false) {
  const pages: MeshPage[] = [],
    data: Uint8Array<ArrayBuffer>[] = [];
  let bytes = 0;
  function add(lo: number, hi: number, strips: number, children: number[]) {
    const id = pages.length;
    const vertices = (strips + 1) * 2,
      triangles = strips * 2;
    const color = [Number(id === 0), Number(id === 1), Number(id === 2), 1];
    const array = new Uint8Array(vertices * 48 + triangles * 12);
    const out = new Float32Array(array.buffer);
    const indices = new Uint32Array(array.buffer, 48 * vertices);
    for (let j = 0; j <= strips; j++) {
      const x = lo + ((hi - lo) * j) / strips;
      for (const k of [0, 1])
        out.set([x, k * 2 - 1, 0.5, 0, 0, 1, j / strips, k, ...color], (j * 2 + k) * 12);
      const a = j * 2;
      if (j < strips) indices.set([a, a + 2, a + 3, a, a + 3, a + 1], 6 * j);
    }
    const page: MeshPage = {
      id,
      offset: bytes,
      bytes: array.byteLength,
      vertices,
      triangles,
      min: [lo, -1, 0.5],
      max: [hi, 1, 0.5],
      children,
      error: children.length ? 0.125 : 0,
    };
    bytes += array.byteLength;
    pages.push(page);
    data.push(array);
  }
  add(-1, 1, 1, [1, 2]);
  add(-1, 0, 65, splitLeft ? [3, 4] : []);
  add(0, 1, 5, []);
  if (splitLeft) {
    add(-1, -0.5, 10, []);
    add(-0.5, 0, 10, []);
  }
  const manifest: MeshManifest = { version: 1, tangents: false, vertexAlpha: false, pages };
  const read: MeshReader = async ({ id }) => data[id];
  return { manifest, bytes, read };
}

function gallery(device: GPUDevice, memory: Memory) {
  const renderer = new Renderer(device, "rgba8unorm", {
    memory,
    shadowSize: 64,
    surfaceWGSL: "s.albedo=vec3f(0); s.emission=f.color.rgb*8.;",
  });
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  function show(batches: Frame["batches"], overrides: Partial<Frame> = {}) {
    submitCommands(device, (encoder) =>
      renderer.render(encoder, target.createView(), {
        camera,
        width: 64,
        height: 64,
        msaa: false,
        shadows: false,
        batches,
        ...overrides,
      }),
    );
  }
  async function coverage(coarse: boolean) {
    const { data } = await readPixels(device, target);
    for (let i = 0; i < 4096; i++) {
      const wanted = coarse ? 0 : i % 32 < 16 ? 1 : 2;
      if (data[4 * i + wanted] < 216 || data[i * 4 + ((wanted + 1) % 3)] > 90)
        throw Error(`Wrong cut at ${i % 64},${i >> 6}: ${data.slice(4 * i, 4 * i + 3)}`);
    }
  }
  return {
    renderer,
    target,
    show,
    coverage,
    destroy() {
      renderer.destroy();
      target.destroy();
    },
  };
}
export async function checkProjectedCut(device: GPUDevice) {
  const memory = new Memory();
  const view = gallery(device, memory);
  const { manifest, bytes, read } = poster();
  const mesh = await openVirtualMesh(device, manifest, read, { bytes, memory, errorPixels: 1 });
  const batch = { mesh, instances, surface: "custom" as const, revision: 1 };
  try {
    view.show([batch]);
    await view.coverage(true);
    await mesh.idle();
    const cold = mesh.stats();
    check(
      cold.camera.triangles === 4 && cold.camera.fallback === 2 && cold.resident === 3,
      `Cold camera cut ${JSON.stringify(cold)}`,
    );
    view.show([batch]);
    await view.coverage(false);
    const hot = await mesh.collect();
    check(
      hot.camera.pages === 4 &&
        hot.camera.meshlets === 6 &&
        hot.camera.triangles === 280 &&
        hot.camera.fallback === 0 &&
        hot.shadow.triangles === 0,
      `Hot camera cut ${JSON.stringify(hot)}`,
    );
    check(mesh.page(1).camera === 2, "Page visibility lost instance counts");
    check(
      (await view.renderer.readStats()).visible === 2,
      "Instance culling did not precede page selection",
    );
    mesh.configure({ errorPixels: 8 });
    view.show([batch], { shadows: true });
    await view.coverage(true);
    const far = await mesh.collect();
    check(
      far.camera.triangles === 4 && far.shadow.triangles === 6 && far.idleBytes > 0,
      `Shadow view discarded an independent caster ${JSON.stringify(far)}`,
    );
    mesh.trim();
    check(mesh.stats().resident === 1, "Trimming evicted the wrong cut");
    view.show([batch], { shadows: true });
    await view.coverage(true);
  } finally {
    view.destroy();
    mesh.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(
    memory.status().count === 0,
    `Streaming resources leaked ${JSON.stringify(memory.status())}`,
  );
}

export async function checkClusterFallback(device: GPUDevice) {
  const memory = new Memory();
  const { manifest, bytes, read } = poster();
  const view = gallery(device, memory);
  let fail = true;
  const flaky: MeshReader = (range, signal) =>
    range.id === 2 && fail ? Promise.reject(Error("Unavailable")) : read(range, signal);
  try {
    for (const capacity of [bytes - 4, bytes]) {
      const mesh = await openVirtualMesh(device, manifest, flaky, { bytes: capacity, memory });
      const batch = { mesh, instances, surface: "custom" as const };
      try {
        view.show([batch]);
        await mesh.idle();
        view.show([batch]);
        await view.coverage(true);
        const stats = await mesh.collect();
        check(
          stats.camera.fallback === 2 && stats.resident === 1,
          "Missing child created an incomplete cut",
        );
        if (capacity === bytes) {
          check(Object.keys(stats.failed).length === 1, "Read failure missing");
          fail = false;
          mesh.retry();
          await mesh.idle();
          view.show([batch]);
          await view.coverage(false);
        } else check(stats.budgetLimited === 1, "Tight heap was not reported");
        view.show([]);
      } finally {
        mesh.destroy();
      }
    }
  } finally {
    view.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Failed cut leaked memory");
}
export async function checkVirtualMeshLifetime(device: GPUDevice) {
  const memory = new Memory();
  const view = gallery(device, memory);
  const { manifest, bytes, read } = poster();
  const mesh = await openVirtualMesh(device, manifest, read, { bytes, memory });
  try {
    view.show([{ mesh, instances }]);
    await mesh.idle();
    const before = memory.status();
    const slots = 4 * 3 * 32;
    mesh.destroy();
    await device.queue.onSubmittedWorkDone();
    const released = before.vram.used - memory.status().vram.used;
    check(
      released >= bytes + slots,
      `Disposing a virtual mesh retained its private visibility slots: ${released} < ${bytes + slots}`,
    );
    check(!mesh.usableOn(device), "Destroyed geometry can still be rendered");
    view.show([]);
  } finally {
    mesh.destroy();
    view.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Repeated disposal leaked resources");
}
export async function checkSharedCuts(device: GPUDevice) {
  const memory = new Memory(),
    a = gallery(device, memory),
    b = gallery(device, memory);
  const { manifest, read } = poster();
  const mesh = await openVirtualMesh(device, manifest, read, { memory });
  const vp = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, -1, 0, 0, 0.1, 0]);
  const projection = { camera: { position: [0, 0, 0] as const, viewProjection: vp } };
  function view(z: number) {
    const model = matrix();
    model[14] = z - 0.5;
    return [{ mesh, instances: [{ model }] }];
  }
  try {
    a.show(view(-1), projection);
    b.show(view(-32), projection);
    await mesh.idle();
    a.show(view(-1), projection);
    b.show(view(-32), projection);
    await mesh.idle();
    const stats = mesh.stats();
    check(
      stats.views === 2 && stats.camera.triangles === 142 && stats.camera.fallback === 0,
      `Simultaneous cuts disagreed ${JSON.stringify(stats)}`,
    );
    check(
      stats.idleBytes === 0 && mesh.page(0).camera === 1 && mesh.page(1).camera === 1,
      "Far view evicted near detail",
    );
    a.destroy();
    mesh.trim();
    check(
      mesh.stats().resident === 1 && mesh.stats().views === 1,
      "Released view still pins its detail",
    );
    b.show(view(-32), projection);
    await mesh.idle();
    check(mesh.stats().camera.triangles === 2, "Lost surviving camera");
  } finally {
    a.destroy();
    b.destroy();
    mesh.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Shared data was retained");
}

export async function checkAbortedClusterRead(device: GPUDevice) {
  const memory = new Memory(),
    view = gallery(device, memory);
  const { manifest, read } = poster();
  const mesh = await openVirtualMesh(device, manifest, read, { memory });
  const batches = [{ mesh, instances }];
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  try {
    let rejected = false;
    try {
      submitCommands(device, (encoder) => {
        view.renderer.render(encoder, target.createView(), {
          width: 64,
          height: 64,
          batches,
          camera,
          msaa: false,
        });
        throw Error("Cancel before submit");
      });
    } catch (error) {
      rejected = error instanceof Error && error.message === "Cancel before submit";
    }
    check(rejected, "Canceled frame submitted");
    const cold = await mesh.collect();
    check(
      cold.feedback.completed === 0 && cold.resident === 1,
      "Unsubmitted page requests leaked through",
    );
    for (let i = 0; i < 12; i++) view.show(batches);
    await mesh.idle();
    view.show(batches);
    const hot = await mesh.collect();
    check(hot.feedback.errors === 0 && hot.camera.triangles === 280, "Feedback failed to recover");
  } finally {
    target.destroy();
    view.destroy();
    mesh.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Canceled frame retained memory");
}

export async function checkClusterInspection(device: GPUDevice) {
  const memory = new Memory(),
    view = gallery(device, memory);
  const { manifest, read } = poster();
  const mesh = await openVirtualMesh(device, manifest, read, { memory });
  const batch = { mesh, instances, surface: "custom" as const };
  try {
    async function sample(x: number) {
      return (await readPixels(device, view.target, { x, y: 17, width: 1, height: 1 })).data;
    }
    mesh.configure({ display: "residency" });
    view.show([batch]);
    const cold = await sample(3);
    check(
      cold[0] > 200 && cold[1] > 90 && cold[2] < 60,
      `Parent fallback should be amber: ${cold}`,
    );
    await mesh.idle();
    view.show([batch]);
    const leaf = await sample(28);
    check(leaf[0] < 75 && leaf[1] > 190 && leaf[2] > 90, `Available leaf should be green: ${leaf}`);
    mesh.configure({ display: "pages" });
    view.show([batch]);
    const a = await sample(5),
      b = await sample(26);
    check(
      a.some((channel, i) => Math.abs(channel - b[i]) > 20),
      "Page display merged distinct clusters",
    );
    mesh.configure({ display: "meshlets" });
    view.show([batch]);
    check(mesh.stats().display === "meshlets", "Lost inspection mode");
    mesh.configure({ display: "shaded" });
    view.show([batch]);
    await view.coverage(false);
  } finally {
    view.destroy();
    mesh.destroy();
  }
}

export async function checkVirtualOperations(device: GPUDevice) {
  const memory = new Memory(),
    view = gallery(device, memory);
  const { manifest, read } = poster();
  const mesh = await openVirtualMesh(device, manifest, read, { memory });
  const catalog = new Catalog();
  let reset = 0;
  const detach = catalog.install(virtualMeshOperations([mesh], "rock", { reset: () => reset++ }));
  const reader = catalog.connect(["read"]),
    editor = catalog.connect(["read", "debug", "write"]);
  try {
    view.show([{ mesh, instances }]);
    check((await reader.invoke("rock.stats")).ok, "GPU statistics missing");
    for (const [op, data] of [
      ["page", { id: 1, part: 0 }],
      ["set", { display: "pages" }],
      ["settle", {}],
      ["retry", {}],
      ["trim", {}],
    ] as const)
      check(
        !(await reader.invoke(`rock.${op}`, data)).ok,
        "Incorrectly authorized geometry operation",
      );
    check(!(await editor.invoke("rock.page", { part: 1, id: 0 })).ok, "Unknown part accepted");
    check(
      (await editor.invoke("rock.settle")).ok && mesh.stats().resident === 3,
      "Failed to wait for page uploads",
    );
    check((await editor.invoke("rock.page", { id: 1, part: 0 })).ok, "Page inspection failed");
    check(
      !(await editor.invoke("rock.set", { display: "unknown", errorPixels: 3 })).ok && reset === 0,
      "Invalid inspection mode accepted",
    );
    check(
      (await editor.invoke("rock.set", { display: "residency", errorPixels: 6 })).ok &&
        mesh.stats().display === "residency" &&
        reset === 1,
      "GPU controls not applied",
    );
    view.show([{ mesh, instances }]);
    await mesh.idle();
    check(
      (await editor.invoke("rock.trim")).ok && mesh.stats().resident === 1,
      "Manual trim kept unused pages",
    );
    check((await editor.invoke("rock.retry")).ok, "Could not clear failed requests");
  } finally {
    detach();
    view.destroy();
    mesh.destroy();
  }
}
