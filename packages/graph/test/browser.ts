import { readPixels } from "@crystal/gpu";
import { compileGraph } from "@crystal/graph";
import { createGraphTextures, type GraphTextures } from "@crystal/graph/textures";
import { BudgetError, Memory } from "@crystal/resources";

function check(test: unknown, message: string): asserts test {
  if (!test) throw Error(message);
}
interface Context {
  encoder: GPUCommandEncoder;
  textures: GraphTextures;
  target: GPUTexture;
}
function paint(key: string, color: GPUColor) {
  return ({ encoder, textures }: Context) => {
    encoder
      .beginRenderPass({
        colorAttachments: [
          { view: textures.view(key), loadOp: "clear", storeOp: "store", clearValue: color },
        ],
      })
      .end();
  };
}
const graph = compileGraph<Context>(
  [
    { name: "Red", writes: ["a"], run: paint("a", [1, 0, 0, 1]) },
    {
      name: "Preserve",
      reads: ["a"],
      writes: ["b"],
      run: ({ encoder, textures }) => {
        encoder.copyTextureToTexture(
          { texture: textures.get("a") },
          { texture: textures.get("b") },
          [1, 1],
        );
      },
    },
    { name: "Blue", reads: ["b"], writes: ["c"], run: paint("c", [0, 0, 1, 1]) },
    {
      name: "Display",
      reads: ["b", "c"],
      writes: ["screen"],
      run: ({ encoder, textures, target }) => {
        for (const [x, key] of ["b", "c"].entries()) {
          encoder.copyTextureToTexture(
            { texture: textures.get(key) },
            { texture: target, origin: [x, 0] },
            [1, 1],
          );
        }
      },
    },
    {
      name: "Dormant",
      writes: ["unused"],
      run() {
        throw Error("Culled pass ran");
      },
    },
  ],
  { outputs: ["screen"] },
);

function descriptors() {
  const usage =
    GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT;
  const item = { width: 1, height: 1, format: "rgba8unorm" as const, usage };
  return { a: item, b: item, c: item, unused: { ...item, width: 1024, height: 1024 } };
}

export async function checkGraphTextures(device: GPUDevice) {
  const memory = new Memory({ vram: 8 });
  const buffers = createGraphTextures(device, graph, descriptors(), { memory });
  const target = device.createTexture({
    size: [2, 1],
    format: "rgba8unorm",
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST,
  });
  try {
    const { vram, saved, slots } = buffers.inspect();
    check(
      vram === 8 && saved === 4 && slots.length === 3,
      "Culled or aliased textures charged twice",
    );
    check(
      buffers.get("a") === buffers.get("c") && buffers.get("b") !== buffers.get("a"),
      "Wrong physical texture ownership",
    );
    check(buffers.view("a") === buffers.view("c"), "Views of shared textures were not cached");
    check(memory.status().vram.used === 8, "Missing transient charge");
    const encoder = device.createCommandEncoder();
    graph.run({ encoder, textures: buffers, target });
    device.queue.submit([encoder.finish()]);
    buffers.destroy();
    check(memory.status().vram.pending === 8, "Retired before queue completion");
    buffers.destroy();
    const { data } = await readPixels(device, target);
    check(data.join(",") === "255,0,0,255,0,0,255,255", "Alias changed an earlier pass output");
    check(!memory.status().count, "Graph targets remained live");
    let stopped = false;
    try {
      buffers.view("b");
    } catch {
      stopped = true;
    }
    check(stopped, "Destroyed group returned a stale view");
  } finally {
    target.destroy();
    buffers.destroy();
  }
}

export async function checkGraphTextureBoundaries(device: GPUDevice) {
  const memory = new Memory({ vram: 8 });
  const spec = descriptors();
  for (const change of [
    { width: 2 },
    { format: "bgra8unorm" as const },
    { usage: GPUTextureUsage.RENDER_ATTACHMENT },
  ]) {
    let denied = false;
    try {
      const group = createGraphTextures(
        device,
        graph,
        { ...spec, c: { ...spec.c, ...change } },
        { memory },
      );
      group.destroy();
    } catch (error) {
      denied = error instanceof BudgetError;
    }
    check(denied, "Incompatible target reused a physical slot");
    check(!memory.status().count, "Denied graph consumed budget");
  }
}
