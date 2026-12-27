import { Catalog } from "@crystal/agent";
import { box, camera, transform } from "@crystal/geometry";
import { readPixels, submitCommands } from "@crystal/gpu";
import { Memory } from "@crystal/resources";
import { SceneView } from "@crystal/view";
import { inspectionOperations } from "@crystal/view/agent";
import { SurfaceInspector } from "@crystal/view/inspection";
import { createStandardView } from "@crystal/view/standard";

function check(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason);
}

function attempt(change: () => void) {
  try {
    change();
  } catch {
    return true;
  }
  return false;
}

export async function checkSurfaceInspection(device: GPUDevice) {
  const memory = new Memory();
  const view = createStandardView(device, "rgba8unorm", { memory, shadowSize: 8 });
  const inspector = new SurfaceInspector(device, "rgba8unorm", view, { memory });
  const mesh = view.renderer.createMesh(box([2, 2, 2]));
  const target = device.createTexture({
    size: [120, 80],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const catalog = new Catalog();
  const remove = catalog.install(inspectionOperations(inspector, "stage.inspect"));
  const ro = catalog.connect(["read"]);
  const api = catalog.connect(["read", "write"]);
  const set = (input: object) => api.invoke("stage.inspect.set", input);
  async function draw(shift = 0) {
    const pose = { model: transform([shift, 0, 0]), roughness: 0.63, motionId: "crate" };
    submitCommands(device, (encoder) =>
      view.render(encoder, target.createView(), {
        width: 120,
        height: 80,
        shadows: false,
        camera: camera({ position: [0, 0, 4], target: [0, 0, 0], aspect: 1.5, near: 0.1 }),
        batches: [{ mesh, instances: [pose] }],
      }),
    );
    const { data } = await readPixels(device, target);
    return (x = 60, y = 40) => Array.from(data.slice((120 * y + x) * 4, (120 * y + x) * 4 + 3));
  }
  try {
    check((await ro.invoke("stage.inspect.stats")).ok, "Inspector settings unavailable");
    check(
      !(await ro.invoke("stage.inspect.set", { mode: "normal" })).ok,
      "Read permission changed the surface",
    );
    check(!inspector.inspect().active, "Inspection started without a request");
    await draw();
    const color = (await draw())(2, 2);
    check((await set({ mode: "normal", split: 0.5 })).ok, "Surface normal view unavailable");
    check(
      view.graph.inspect().passes.at(-1) === "Surface inspection",
      "Pass did not follow grading",
    );
    const normal = await draw();
    check(
      normal(2, 2).every((v, i) => Math.abs(v - color[i]) < 3),
      "The comparison damaged the uninspected side",
    );
    const [r, g, b] = normal(63);
    check(
      Math.abs(r - 128) < 3 && Math.abs(g - 128) < 3 && b > 251,
      "World normal not decoded from the attachment",
    );
    check(
      normal(112, 4).every((v) => v < 30),
      "Sky treated as a valid surface",
    );
    check(inspector.inspect().bytes === 112, "Unexpected surface inspector storage");
    const revision = view.graph.revision;
    inspector.configure({ mode: "roughness", split: 0 });
    check(
      (await draw())().every((x) => Math.abs(x - 161) < 3),
      "Roughness channel missing",
    );
    inspector.configure({ mode: "fresnel" });
    check(
      (await draw())().every((x) => Math.abs(x - 10) < 3),
      "Dielectric base reflectance missing",
    );
    inspector.configure({ mode: "indirect" });
    check(
      (await draw())().some((x) => x > 12),
      "Indirect light lost to tonemapping",
    );
    inspector.configure({ mode: "depth", range: 15 });
    const near = (await draw())();
    inspector.configure({ range: 3 });
    const far = (await draw())();
    check(
      near[1] > near[0] && far[0] > near[0] + 70,
      "Reverse depth did not reconstruct metric range",
    );
    check(view.graph.revision === revision, "Changing channels discarded temporal history");
    inspector.configure({ mode: "motion" });
    const stationary = (await draw())();
    const moved = (await draw(0.22))();
    check(Math.max(...stationary) < 38 && Math.max(...moved) > 70, "Previous-frame motion missing");
    check(
      !(await set({ mode: "invalid" })).ok && !(await set({ split: 1.5 })).ok,
      "Invalid panel input accepted",
    );
    check(
      attempt(() => inspector.configure({ range: NaN })) && inspector.inspect().mode === "motion",
      "Invalid update broke the active view",
    );
    view.graph.select({ resolution: "quality" });
    inspector.configure({ mode: "normal" });
    check((await draw())()[2] > 250, "The image failed to follow a TSR resize");
    check((await set({ mode: "off" })).ok, "Inspection could not be disabled");
    check(
      !view.graph.inspect().passes.includes("Surface inspection") &&
        inspector.inspect().bytes === 0,
      "Inspection stayed attached",
    );
    await draw();
  } finally {
    remove();
    inspector.destroy();
    inspector.destroy();
    mesh.destroy();
    target.destroy();
    view.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Surface inspector retained memory");
  }
}

export async function checkInspectionFallbacks(device: GPUDevice) {
  const memory = new Memory();
  const plain = new SceneView(device, "rgba8unorm", { memory, shadowSize: 8 });
  const single = new SceneView(device, "rgba8unorm", { memory, shadowSize: 8, surfaceData: true });
  const denied = new Memory({ vram: 1 });
  const inspector = new SurfaceInspector(device, "rgba8unorm", single, { memory });
  const blocked = new SurfaceInspector(device, "rgba8unorm", single, { memory: denied });
  try {
    check(
      attempt(() => new SurfaceInspector(device, "rgba8unorm", plain, { memory })),
      "Accepted a view without surface attachments",
    );
    check(
      attempt(() => inspector.configure({ mode: "motion" })),
      "Accepted a view without motion",
    );
    check(
      attempt(() => blocked.configure({ mode: "normal" })) && !blocked.inspect().active,
      "Budget failure attached a pass",
    );
    inspector.configure({ mode: "normal" });
    const duplicate = new SurfaceInspector(device, "rgba8unorm", single, { memory });
    check(
      attempt(() => duplicate.configure({ mode: "normal" })),
      "Duplicate extension installed",
    );
    duplicate.destroy();
    check(inspector.inspect().active, "Failed installation detached another inspector");
    inspector.destroy();
    check(
      attempt(() => inspector.configure({ mode: "normal" })),
      "Destroyed inspector changed the graph",
    );
  } finally {
    inspector.destroy();
    blocked.destroy();
    single.destroy();
    plain.destroy();
    await device.queue.onSubmittedWorkDone();
    check(
      memory.status().count === 0 && denied.status().count === 0,
      "Rejected inspection leaked memory",
    );
  }
}

export async function checkInspectionDisplayTransfer(device: GPUDevice) {
  const memory = new Memory();
  const format = "bgra8unorm-srgb";
  const view = new SceneView(device, format, { surfaceData: true, memory, shadowSize: 8 });
  const inspector = new SurfaceInspector(device, format, view, { memory });
  const target = device.createTexture({
    size: [48, 48],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const mesh = view.renderer.createMesh(box([1, 1, 1]));
  try {
    inspector.configure({ mode: "roughness" });
    submitCommands(device, (encoder) =>
      view.render(encoder, target.createView(), {
        width: 48,
        height: 48,
        shadows: false,
        camera: camera({ position: [0, 0, 2], target: [0, 0, 0], aspect: 1 }),
        batches: [{ mesh, instances: [{ model: transform(), roughness: 0.5 }] }],
      }),
    );
    const { data } = await readPixels(device, target, { x: 24, y: 24, width: 1, height: 1 });
    check(
      Math.abs(data[0] - 128) < 3,
      `Expected half roughness after sRGB transfer, received ${data[0]}`,
    );
  } finally {
    inspector.destroy();
    mesh.destroy();
    target.destroy();
    view.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Inspection retained a display attachment");
  }
}
