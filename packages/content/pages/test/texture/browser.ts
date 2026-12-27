import { Catalog } from "@crystal/agent";
import { type GPUFrame, openGPU, readPixels } from "@crystal/gpu";
import { pageId } from "@crystal/pages";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { virtualTextureOperations } from "../../src/texture/agent.ts";
import { proceduralTiles, VirtualTexture } from "../../src/texture/index.ts";

function expect(test: unknown, message: string): asserts test {
  if (!test) throw Error(message);
}

const matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const panel = {
  vertices: new Float32Array(
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([x, y]) => [x, y, 0.5, 0, 0, -1, 0.5 * x + 0.5, 0.5 * y + 0.5, 1, 1, 1, 1]),
  ),
  indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
};
export async function checkVirtualTexture(device: GPUDevice) {
  const memory = new Memory({ ram: 262144, vram: 262144 });
  const source = proceduralTiles(8, (u, _v, level) =>
    level === 0 ? [255, 0, 0, 255] : [0, 255, 255 * u, 255],
  );
  const vt = new VirtualTexture(device, {
    maxLevel: 1,
    capacity: 5,
    source,
    memory,
    maxUploads: 2,
    maxLoads: 2,
  });
  const renderer = new Renderer(device, "rgba8unorm", {
    material: vt.binding,
    shadowSize: 8,
    surfaceWGSL: "s.albedo=vec3f(0); s.emission+=virtualSample(uv,1u).rgb;",
  });
  const mesh = renderer.createMesh(panel);
  const target = device.createTexture({
    size: [64, 64],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const pbr = renderer.createMaterial({ emission: [0.15, 0, 0], alphaCutoff: 0.5 });
  const draw = async (mapped = false) => {
    const encoder = device.createCommandEncoder();
    renderer.render(encoder, target.createView(), {
      width: 64,
      height: 64,
      shadows: false,
      msaa: false,
      camera: { position: [0, 0, -1], viewProjection: matrix },
      batches: [
        { mesh, ...(mapped && { pbr }), surface: "custom", instances: [{ model: matrix }] },
      ],
    });
    const read = vt.capture(encoder);
    device.queue.submit([encoder.finish()]);
    await read();
    return (await readPixels(device, target)).data;
  };
  try {
    const before = await draw();
    expect(before[0] > before[1] + 100, "Missing page had no coarse fallback");
    expect(vt.stats().wanted === 4, "Shader did not request all four quadrants");
    await vt.settle();
    expect(vt.stats().resident === 5, "Feedback did not refine the texture");
    const after = await draw();
    expect(after[1] > after[0] + 100, "Fine pages did not replace the fallback");
    expect(
      Math.abs(after[31 * 4 + 2] - after[32 * 4 + 2]) <= 4,
      "Bilinear seam at the tile boundary",
    );
    const combined = await draw(true);
    expect(
      combined[0] > after[0] + 40 && combined[1] === after[1],
      "PBR hid virtual texture feedback",
    );
    vt.invalidate();
    expect(vt.stats().resident === 1, "Invalidation removed the root or retained stale pages");
    const again = await draw();
    expect(again[0] > again[1] + 100, "Stale GPU mapping survived invalidation");
  } finally {
    vt.destroy();
    renderer.destroy();
    target.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  expect(memory.status().count === 0, "Virtual texture leaked allocations");
}

export async function checkTileReadbackPressure(device: GPUDevice) {
  const vt = new VirtualTexture(device, {
    maxLevel: 1,
    capacity: 2,
    source: proceduralTiles(4, () => [0, 0, 0, 255]),
  });
  try {
    vt.request([2]);
    const encoder = device.createCommandEncoder();
    const one = vt.capture(encoder);
    const two = vt.capture(encoder);
    const busy = vt.capture(encoder);
    device.queue.submit([encoder.finish()]);
    await busy();
    expect(vt.stats().wanted === 1, "A skipped readback incorrectly cancelled the visible page");
    await Promise.all([one(), two()]);
    expect(vt.stats().wanted === 0, "Empty feedback did not release the page");
  } finally {
    vt.destroy();
  }
}

export async function checkTileAbort() {
  const surface = await openGPU(new OffscreenCanvas(67, 45));
  const { device } = surface;
  const memory = new Memory();
  const vt = new VirtualTexture(device, {
    memory,
    maxLevel: 1,
    capacity: 2,
    source: proceduralTiles(7, () => [0, 0, 0, 255]),
  });
  const reason = Error("later draw failed");
  let read = Promise.resolve();
  let callbacks = 0;
  function record({ encoder, afterSubmit }: GPUFrame) {
    const capture = vt.capture(encoder);
    afterSubmit(() => {
      callbacks++;
      read = capture();
    });
  }
  try {
    for (let i = 0; i < 6; i++) {
      try {
        surface.frame((frame) => {
          record(frame);
          throw reason;
        });
      } catch (error) {
        if (error !== reason) throw error;
      }
    }
    expect(!callbacks, "Aborted frames ran post-submit callbacks");
    vt.request([1]);
    surface.frame(record);
    await read;
    expect(
      vt.stats().skippedReadbacks === 0 && vt.stats().wanted === 0,
      "Aborted frames exhausted the feedback pool",
    );
    surface.frame(record);
    vt.destroy();
    await read;
    await device.queue.onSubmittedWorkDone();
    expect(memory.status().count === 0, "Interrupted feedback retained allocations");
  } finally {
    vt.destroy();
    surface.destroy();
  }
}

export async function checkTileDeviceLoss() {
  const surface = await openGPU(new OffscreenCanvas(3, 5));
  const { device } = surface;
  const memory = new Memory();
  const vt = new VirtualTexture(device, {
    memory,
    maxLevel: 1,
    capacity: 1,
    source: proceduralTiles(1, () => [0, 0, 0, 255]),
  });
  let read = Promise.resolve();
  try {
    surface.frame(({ encoder, afterSubmit }) => {
      const capture = vt.capture(encoder);
      afterSubmit(() => {
        read = capture().catch(() => {});
      });
    });
    device.destroy();
    await device.lost;
    vt.destroy();
    await read;
    await device.queue.onSubmittedWorkDone().catch(() => {});
    expect(surface.inspect().lost, "Surface did not observe the lost device");
    expect(memory.status().count === 0, "Lost feedback or texture pool retained memory");
  } finally {
    vt.destroy();
    surface.destroy();
  }
}

export async function checkVirtualTextureAgent(device: GPUDevice) {
  let fail = true;
  const source = proceduralTiles(4, () => [92, 138, 211, 255]);
  const texture = new VirtualTexture(device, {
    source: {
      ...source,
      load: (tile, signal) => {
        if (fail) throw Error("Tile unavailable");
        return source.load(tile, signal);
      },
    },
    maxLevel: 3,
    capacity: 3,
  });
  const catalog = new Catalog();
  const remove = catalog.install(virtualTextureOperations(texture, "sand"));
  const editor = catalog.connect(["read", "write", "debug"]);
  const reader = catalog.connect(["read"]);
  async function call(id: string, input: unknown = {}) {
    const result = await editor.invoke(`sand.${id}`, input);
    if (!result.ok) throw Error(JSON.stringify(result));
    return result.value as Record<string, number>;
  }
  const probe = () => call("probe", { uv: [1, 0.56], level: 3 });
  try {
    expect((await reader.invoke("sand.stats", {})).ok, "Missing read access");
    for (const id of ["retry", "request", "settle", "invalidate", "probe"]) {
      expect(!(await reader.invoke(`sand.${id}`, {})).ok, "Reader modified the tile cache");
    }
    const detail = await probe();
    expect(
      detail.level === 0 && detail.requested === pageId(3, 7, 4),
      "Edge probe missed root fallback",
    );
    expect(
      !(await editor.invoke("sand.probe", { uv: [-0.1, 0.5], level: 1 })).ok,
      "Wrapped invalid UV",
    );
    expect(
      !(await editor.invoke("sand.request", { ids: [1, 3, 85] })).ok,
      "Accepted an invalid trailing page",
    );
    expect(texture.stats().wanted === 0, "Partial request committed");
    await call("request", { ids: [pageId(1, 1, 1)] });
    expect((await call("settle")).failed === 1, "Tile failure disappeared");
    fail = false;
    await call("retry");
    expect((await call("settle")).resident === 2, "Retry did not load the tile");
    expect((await probe()).level === 1, "Ancestor residency was not reported");
    await call("request", { ids: [detail.requested] });
    expect((await call("settle")).resident === 3, "Fine page did not settle");
    expect((await probe()).level === 3, "Requested page was not resident");
    await call("invalidate");
    expect((await probe()).level === 0, "Stale mapping after invalidation");
  } finally {
    remove();
    texture.destroy();
  }
}
