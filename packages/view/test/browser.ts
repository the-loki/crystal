import { Catalog } from "@crystal/agent";
import { AmbientOcclusion } from "@crystal/ao";
import { Fog } from "@crystal/fog";
import { box, camera, transform } from "@crystal/geometry";
import { readPixels, submitCommands } from "@crystal/gpu";
import { FilmGrade } from "@crystal/post/film";
import { Memory } from "@crystal/resources";
import { TemporalAA, TemporalUpscaler } from "@crystal/taa";
import { SceneView, type ViewFrame } from "@crystal/view";
import { viewOperations } from "@crystal/view/agent";
import { createStandardView, createView, standardEffects } from "@crystal/view/standard";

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

export async function checkStandardView(device: GPUDevice) {
  const memory = new Memory();
  const view = createStandardView(device, "rgba8unorm", { memory });
  const image = device.createTexture({
    size: [147, 87],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const catalog = new Catalog();
  const remove = catalog.install(viewOperations(view, "standard"));
  const controls = catalog.connect(["read", "write"]);
  function draw() {
    submitCommands(device, (encoder) => view.render(encoder, image.createView(), frame));
  }
  try {
    draw();
    const { temporal, fog, ao, renderer, graph } = view;
    check(
      view instanceof SceneView && temporal instanceof TemporalUpscaler,
      "Expected the shared graph and temporal upscaler",
    );
    check(
      temporal.inspect().renderWidth === 147 && temporal.inspect().width === 147,
      "Default view downscaled its output",
    );
    check(
      fog?.inspect().mode === "height" && ao?.inspect().mode === "half",
      "Screen effects are not at their standard quality",
    );
    check(
      renderer.screenInputs().depth.format === "depth32float",
      "Standard view lost the floating-point depth attachment",
    );
    check((await renderer.readStats()).occlusionLevels === 0, "Built a pyramid without occluders");
    const mesh = renderer.createMesh(box([1, 1, 1]));
    const instances = [{ model: transform() }];
    const batches = [
      { mesh, occluder: true, instances },
      { mesh, instances: [{ model: transform([0, 0, -1]) }] },
    ];
    submitCommands(device, (encoder) =>
      view.render(encoder, image.createView(), { ...frame, batches }),
    );
    check(
      (await renderer.readStats()).occlusionLevels > 0,
      "Occluders did not enable hierarchical depth",
    );
    const response = await controls.invoke("standard.graph.select", {
      revision: graph.revision,
      selection: { resolution: "quality", ao: "full" },
    });
    check(response.ok, "The standard view bypassed graph controls");
    draw();
    check(
      temporal.inspect().renderWidth === 98 && ao.inspect().width === 98,
      "Quality selection was not applied",
    );
    check(
      (await controls.invoke("standard.fog.set", { mode: "off" })).ok,
      "Cannot disable standard fog",
    );
    check((await controls.invoke("standard.fog.set", {})).ok, "Cannot remove fog overrides");
    check(graph.selection.fog === "height", "Resetting fog lost the configured height mode");
  } finally {
    remove();
    image.destroy();
    view.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Standard effects survived disposal");
  }
}

export async function checkViewComposition(device: GPUDevice) {
  const memory = new Memory();
  check(
    Object.isFrozen(standardEffects),
    "Standard effect factories must not be mutable across applications",
  );
  const minimal = createView(device, "rgba8unorm", { memory, effects: {}, shadowSize: 4 });
  try {
    check(
      minimal.graph.inspect().passes.join(",") === "Forward,Grade",
      "Empty effects contain hidden passes",
    );
    check(
      !minimal.temporal && !minimal.ao && !minimal.fog && !minimal.surfaceData,
      "Empty graph allocated effects",
    );
  } finally {
    minimal.destroy();
  }
  const custom = createView(device, "rgba8unorm", {
    memory,
    shadowSize: 4,
    fog: "volume",
    ao: "off",
    effects: { ...standardEffects, temporal: (gpu, options) => new TemporalAA(gpu, options) },
  });
  try {
    const { selection, passes } = custom.graph.inspect();
    check(
      custom.temporal instanceof TemporalAA && !selection.resolution,
      "TAA should have no upscale control",
    );
    check(
      passes.includes("Volumetric fog") &&
        passes.includes("TemporalAA") &&
        !passes.includes("Ambient occlusion"),
      "Override ignored",
    );
    const catalog = new Catalog(),
      remove = catalog.install(viewOperations(custom));
    try {
      const reader = catalog.connect(["read"]);
      check(
        (await reader.invoke("view.taa.stats")).ok && !(await reader.invoke("view.tsr.stats")).ok,
        "Controls did not follow the installed provider",
      );
    } finally {
      remove();
    }
  } finally {
    custom.destroy();
  }
  const configured = createStandardView(device, "rgba8unorm", {
    memory,
    shadowSize: 4,
    resolution: "quality",
    fog: "off",
    ao: "full",
  });
  try {
    check(
      configured.size(147, 87).width === 98 &&
        configured.graph.selection.ao === "full" &&
        configured.graph.selection.fog === "off",
      "Startup quality settings ignored",
    );
    configured.overrideAO({ mode: "off" });
    configured.overrideAO({});
    check(
      configured.graph.selection.ao === "full",
      "Resetting AO lost the configured full resolution",
    );
    configured.overrideFog({ mode: "height" });
    configured.overrideFog({});
    check(configured.graph.selection.fog === "off", "Resetting fog ignored the startup preset");
  } finally {
    configured.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Factory left resources in the shared budget");
}

export async function checkFailedViewConstruction(device: GPUDevice) {
  const memory = new Memory();
  async function expectFailure(build: () => SceneView, match: RegExp) {
    let error = "";
    try {
      build().destroy();
    } catch (e) {
      error = String(e);
    }
    check(match.test(error), `Expected a construction failure, got ${error}`);
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, `Resources outlived failed startup (${error})`);
  }
  await expectFailure(
    () =>
      createView(device, "rgba8unorm", {
        memory,
        effects: {
          ...standardEffects,
          temporal() {
            throw Error("History unavailable");
          },
        },
      }),
    /History unavailable/,
  );
  await expectFailure(
    () => createStandardView(device, "rgba8unorm", { memory, shadowSize: -1 }),
    /shadow/,
  );
  await expectFailure(
    () => createView(device, "rgba8unorm", { memory, shadowSize: 4, effects: {}, fog: "height" }),
    /fog/,
  );
  await expectFailure(
    () =>
      createView(device, "rgba8unorm", {
        memory,
        shadowSize: 4,
        effects: { temporal: (gpu, options) => new TemporalAA(gpu, options) },
        resolution: "quality",
      }),
    /resolution/,
  );
}

export async function checkViewFilmGrade(device: GPUDevice) {
  const memory = new Memory();
  const grade = new FilmGrade({ stops: 0.35 });
  const view = createStandardView(device, "rgba8unorm", { grade, memory, shadowSize: 4 });
  const catalog = new Catalog();
  const remove = catalog.install(viewOperations(view, "camera"));
  try {
    check(view.post.grade === grade, "View lost the film grade");
    const controls = catalog.connect(["read", "write"]);
    check((await controls.invoke("camera.grade.set", { stops: -0.4 })).ok, "Grade control missing");
    check(grade.inspect().stops === -0.4, "Control did not update this camera");
    check((await controls.invoke("camera.grade.reset")).ok, "Grade reset failed");
    check(grade.inspect().stops === 0.35, "Control reset lost authored exposure");
  } finally {
    remove();
    view.destroy();
  }
  const plain = new SceneView(device, "rgba8unorm", { memory, shadowSize: 4 });
  try {
    check(
      !viewOperations(plain).some((op) => op.id.startsWith("view.grade.")),
      "Unused grade controls exposed",
    );
  } finally {
    plain.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Graded views retained budget after disposal");
}

export async function checkForegroundAgainstOpaqueFog(device: GPUDevice) {
  const memory = new Memory();
  const view = new SceneView(device, "rgba8unorm", {
    memory,
    shadowSize: 4,
    foreground: true,
    surfaceData: true,
    fog: new Fog(device, { memory }),
    initial: { fog: "height" },
  });
  const color = device.createTexture({
    format: "rgba8unorm",
    size: [64, 64],
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  const mesh = view.renderer.createMesh(box());
  const wall = {
    mesh,
    instances: [
      { model: transform([0, 0, -40], [0, 0, 0], [65, 65, 1]), tint: [0, 0, 0] as const },
    ],
  };
  const marker = {
    mesh,
    instances: [{ model: transform([0, 0, -3]), emissive: 1, tint: [1, 0.02, 0] as const }],
  };
  const blocker = {
    mesh,
    instances: [{ model: transform([0, 0, -1.7]), emissive: 1, tint: [0, 1, 0] as const }],
  };
  const scene: ViewFrame = {
    width: 64,
    height: 64,
    batches: [],
    camera: camera({ position: [0, 0, 0], target: [0, 0, -1], aspect: 1 }),
    shadows: false,
    environment: { ambient: [0, 0, 0], sunColor: [0, 0, 0] },
    fog: { color: [0, 0, 1], distance: 64, start: 3, layers: [{ density: 0.23 }] },
    post: { bloom: 0 },
  };
  async function draw(batches: ViewFrame["batches"]) {
    submitCommands(device, (e) => view.render(e, color.createView(), { ...scene, batches }));
    const image = await readPixels(device, color);
    return Array.from(image.data.subarray(4 * 2080, 4 * 2080 + 3));
  }
  try {
    const inline = await draw([wall, { ...marker, transparent: true }]);
    check(inline[2] > inline[0] + 100, `Depth fog should cover the inline effect: ${inline}`);
    const late = { ...marker, transparent: "foreground" as const };
    const lit = await draw([wall, late]);
    check(lit[0] > lit[2] + 100, `Fog from the wall leaked onto the foreground: ${lit}`);
    const covered = await draw([wall, late, blocker]);
    check(covered[1] > covered[0] + 100, `Foreground lost the opaque depth test: ${covered}`);
    const empty = await draw([wall]);
    check(empty[2] > empty[0] + 100, `Stale foreground after the gate disappeared: ${empty}`);
    let overlays = 0;
    submitCommands(device, (e) => {
      const record = {
        ...scene,
        msaa: false,
        overlay: () => {
          overlays++;
        },
      };
      const complete = view.renderer.renderLayers(e, view.post.source(64, 64), record);
      check(complete && !overlays, "The overlay must follow fog even without foreground batches");
      complete();
      let expired = false;
      try {
        complete();
      } catch {
        expired = true;
      }
      check(expired && Number(overlays) === 1, "Foreground recording was reusable");
    });
    const { passes } = view.graph.inspect();
    check(
      passes.indexOf("Foreground") > passes.indexOf("Height fog") && passes.at(-1) === "Grade",
      "Unexpected pass order",
    );
  } finally {
    mesh.destroy();
    view.destroy();
    color.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Foreground retained GPU memory");
}
export {
  checkInspectionDisplayTransfer,
  checkInspectionFallbacks,
  checkSurfaceInspection,
} from "./inspection.ts";
