import { Catalog } from "@crystal/agent";
import { AmbientOcclusion } from "@crystal/ao";
import { Fog } from "@crystal/fog";
import { camera } from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { Memory } from "@crystal/resources";
import { TemporalAA, TemporalUpscaler } from "@crystal/taa";
import { SceneView, type ViewFrame } from "@crystal/view";
import { viewOperations } from "@crystal/view/agent";

function check(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
const frame: ViewFrame = {
  width: 147,
  height: 87,
  camera: camera({ position: [0, 2, 4], target: [0, 0, 0], aspect: 147 / 87 }),
  batches: [],
  shadows: false,
  post: { bloom: 0.12, threshold: 0.9 },
  fog: { color: [0.07, 0.09, 0.3], distance: 42 },
};

function fixture(device: GPUDevice, mode: "msaa" | "taa" | "tsr") {
  const memory = new Memory();
  const temporal =
    mode === "tsr" ? new TemporalUpscaler(device, { memory }) : new TemporalAA(device, { memory });
  const view = new SceneView(device, "rgba8unorm", {
    memory,
    shadowSize: 4,
    fog: new Fog(device, { memory }),
    ...(mode === "msaa" ? {} : { temporal }),
  });
  const target = device.createTexture({
    format: "rgba8unorm",
    size: [frame.width, frame.height],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const color = target.createView();
  function draw(options: Partial<ViewFrame> = {}) {
    submitCommands(device, (encoder) => view.render(encoder, color, { ...frame, ...options }));
  }
  async function destroy() {
    if (mode === "msaa") temporal.destroy();
    target.destroy();
    view.destroy();
    view.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "View still owns resources");
  }
  return { draw, view, temporal, destroy };
}

export async function checkSceneView(device: GPUDevice) {
  for (const mode of ["msaa", "taa", "tsr"] as const) {
    const { draw, view, destroy, temporal } = fixture(device, mode);
    try {
      const { graph, renderer, fog, post } = view;
      let seen = 0;
      const remove = graph.use("reflection", (passes) => [
        {
          name: "Mirror",
          writes: ["reflection"],
          run: () => {
            seen++;
          },
        },
        ...passes.map((p) => (p.name === "Forward" ? { ...p, reads: ["reflection"] } : p)),
      ]);
      draw();
      check(seen === 1, "Nested reflection skipped");
      check(
        renderer.screenInputs().depth.format === "depth32float" &&
          renderer.screenInputs().depth.sampleCount === (mode === "msaa" ? 4 : 1),
        "Unexpected depth sampling",
      );
      const original = graph.inspect();
      const plan = graph.preview({ fog: "volume", bloom: "off", exposure: "auto" });
      check(
        plan.passes.includes("Volumetric fog") && !original.passes.includes("Volumetric fog"),
        "Preview modified live graph",
      );
      graph.select({ fog: "volume", bloom: "off", exposure: "auto" });
      draw({ time: 1 });
      check(
        fog?.inspect().mode === "volume" && post.exposureStatus().enabled,
        "Graph variants not applied",
      );
      check(post.inspect().transients.physical === 0, "Bloom storage allocated on disabled path");
      for (let i = 1; i < 4; i++) draw({ time: 1 + i / 60 });
      if (mode !== "msaa")
        check(temporal.inspect().sinceReset === 4, "Temporal history was not reused");
      if (temporal instanceof TemporalUpscaler) {
        check(
          temporal.inspect().width === 147 && temporal.inspect().renderWidth === 98,
          "Wrong TSR dimensions",
        );
        graph.select({ resolution: "performance" });
        draw();
        check(
          temporal.inspect().renderWidth === 74 && temporal.inspect().sinceReset === 1,
          "Stale resolution",
        );
      }
      remove();
      graph.select({ fog: "off", bloom: "scene", exposure: "manual" });
      draw();
      check(
        !post.exposureStatus().enabled &&
          post.inspect().transients.physical > 0 &&
          !fog.inspect().gridBytes,
        "Old variant storage survived",
      );
    } finally {
      await destroy();
    }
  }
}

export async function checkSceneViewControl(device: GPUDevice) {
  const { view, draw, destroy } = fixture(device, "tsr");
  const registry = new Catalog();
  const detach = registry.install(viewOperations(view, "camera"));
  const admin = registry.connect(["debug", "read", "write"]);
  const set = (mode: string) => admin.invoke("camera.fog.set", { mode });
  try {
    draw();
    check((await set("height")).ok, "Height fog unavailable");
    draw();
    check(view.fog?.inspect().mode === "height", "Missing fog");
    check((await set("off")).ok, "Unable to disable atmosphere");
    draw();
    check(
      view.fog.inspect().mode === "off",
      "Height fog still claimed to be enabled after removing the pass",
    );
    check((await admin.invoke("camera.tsr.stats")).ok, "Missing reconstruction");
    check(!(await admin.invoke("camera.taa.stats")).ok, "Exposed disabled antialiasing");
    const { revision } = view.graph.inspect();
    const selection = { fog: "volume", exposure: "auto" };
    check(
      (await admin.invoke("camera.graph.select", { revision, selection })).ok,
      "Unavailable choices",
    );
    draw();
    check((await admin.invoke("camera.exposure.histogram")).ok, "No histogram");
    check((await admin.invoke("camera.fog.sample", { x: 1, y: 1, z: 2 })).ok, "No grid");
    check(
      (await admin.invoke("camera.graph.preview", { selection: { fog: "off" } })).ok,
      "Missing preview",
    );
  } finally {
    detach();
    await destroy();
  }
}

export async function checkViewScreenExtension(device: GPUDevice) {
  const memory = new Memory();
  const view = new SceneView(device, "rgba8unorm", { memory, surfaceData: true, shadowSize: 4 });
  const target = device.createTexture({
    size: [frame.width, frame.height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  let seen = 0;
  try {
    view.graph.use("contact", (passes) => [
      ...passes,
      {
        name: "Sample material data",
        reads: ["normalRoughness", "indirect", "depth"],
        sideEffect: true,
        run: ({ scene }) => {
          const { depth, normalRoughness, indirect } = view.renderer.screenInputs();
          check(depth.sampleCount === 1 && normalRoughness && indirect, "Missing surface data");
          check(
            indirect.width === scene.width && scene.msaa === false,
            "Unadvertised attachment dimensions or samples",
          );
          seen++;
        },
      },
    ]);
    submitCommands(device, (e) => view.render(e, target.createView(), frame));
    check(seen === 1, "Dependent pass did not run");
  } finally {
    target.destroy();
    view.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Leaked auxiliary view outputs");
  }
}

export async function checkViewAo(device: GPUDevice) {
  const memory = new Memory();
  const ao = new AmbientOcclusion(device, { memory });
  const temporal = new TemporalUpscaler(device, { memory });
  const view = new SceneView(device, "rgba8unorm", {
    memory,
    shadowSize: 4,
    ao,
    temporal,
    fog: new Fog(device, { memory }),
  });
  const target = device.createTexture({
    size: [frame.width, frame.height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const registry = new Catalog();
  const remove = registry.install(viewOperations(view, "camera"));
  const read = registry.connect(["read"]);
  const admin = registry.connect(["read", "write", "debug"]);
  const draw = () =>
    submitCommands(device, (encoder) =>
      view.render(encoder, target.createView(), { ...frame, msaa: true, ao: { radius: 1.7 } }),
    );
  try {
    const { graph } = view;
    graph.select({ fog: "volume" });
    check(
      graph.inspect().passes.join() === "Forward,Ambient occlusion,Volumetric fog,TSR,Grade",
      "Wrong AO composition order",
    );
    const off = graph.preview({ ao: "off" });
    check(!off.passes.includes("Ambient occlusion"), "AO retained in disabled variant");
    let behind = 0;
    const detach = graph.use("test", (passes) => [
      ...passes,
      {
        name: "Check occluded color",
        reads: ["occluded"],
        sideEffect: true,
        run: (ctx) => {
          check(ctx.scene.msaa === false && ao.inspect().valid, "AO unrecorded at extension");
          behind++;
        },
      },
    ]);
    draw();
    check(behind === 1, "AO output not available");
    detach();
    const active = ao.inspect();
    check(
      active.mode === "half" &&
        active.width === 49 &&
        active.height === 29 &&
        active.radius === 1.7,
      "Incorrect low resolution contacts",
    );
    check((await read.invoke("camera.ao.stats")).ok, "AO stats unavailable");
    check(
      !(await read.invoke("camera.ao.sample", { x: 1, y: 1 })).ok,
      "AO readback permission missing",
    );
    check((await admin.invoke("camera.ao.sample", { x: 1, y: 1 })).ok, "AO readback unavailable");
    check(!(await admin.invoke("camera.ao.set", { steps: 0 })).ok, "Accepted invalid AO steps");
    check(
      (await admin.invoke("camera.ao.set", { mode: "full", intensity: 1.4 })).ok,
      "Cannot set AO quality",
    );
    draw();
    check(
      ao.inspect().width === 98 &&
        ao.inspect().intensity === 1.4 &&
        temporal.inspect().sinceReset === 1,
      "AO did not invalidate history",
    );
    graph.select({ ao: "off" });
    draw();
    check(
      !ao.inspect().bytes && view.renderer.screenInputs().indirect,
      "Disabling AO broke shared attachments",
    );
    check(!(await admin.invoke("camera.ao.sample", { x: 1, y: 1 })).ok, "Stale AO sample");
    check((await admin.invoke("camera.ao.set", {})).ok, "Reset rejected");
    draw();
    check(ao.inspect().mode === "half" && ao.inspect().radius === 1.7, "Scene AO not restored");
  } finally {
    remove();
    target.destroy();
    view.destroy();
    await device.queue.onSubmittedWorkDone();
    check(ao.inspect().destroyed && memory.status().count === 0, "View leaked AO");
  }
}
