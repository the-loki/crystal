/// <reference lib="es2025.float16" />

import { box, camera, lookAt, multiply, orthographic, plane, transform } from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { type ReflectionMode, Reflections, reflectionSize } from "@crystal/reflections";
import { type Batch, Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";

function check(value: unknown, why: string): asserts value {
  if (!value) throw Error(why);
}
const width = 183,
  height = 127;
const capture = (invertedDepth: boolean) =>
  camera({
    position: [0, 1.45, 4],
    target: [0, 0.8, 0],
    aspect: width / height,
    fovY: 1,
    near: invertedDepth ? 1e-8 : 0.06,
    far: 50,
    invertedDepth,
  });
const eye = capture(false);
function setup(device: GPUDevice, invertedDepth = false, view = capture(invertedDepth)) {
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    surfaceData: true,
    invertedDepth,
    shadowSize: 32,
  });
  const mirrors = new Reflections(device, { memory });
  const floor = renderer.createMesh(plane(15, 10));
  const object = renderer.createMesh(box([1.12, 1.9, 0.6]));
  const hdr = device.createTexture({
    size: [width, height],
    format: "rgba16float",
    usage:
      GPUTextureUsage.TEXTURE_BINDING |
      GPUTextureUsage.COPY_SRC |
      GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const dest = hdr.createView();
  const bytesPerRow = Math.ceil((width * 8) / 256) * 256;
  const buffer = device.createBuffer({
    size: bytesPerRow * height,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  async function draw(mode: ReflectionMode, roughness = 0.09, visible = true) {
    const ground: Batch = {
      mesh: floor,
      instances: [{ model: transform(), metallic: 1, roughness }],
    };
    const lamp: Batch = {
      mesh: object,
      instances: [
        { model: transform([0, 1, 0]), tint: [1, 0.05, 0], roughness: 0.78, emissive: 4 },
      ],
    };
    mirrors.configure({ mode, maxRoughness: 0.48 });
    submitCommands(device, (e) => {
      renderer.render(e, dest, {
        camera: view,
        width,
        height,
        batches: visible ? [ground, lamp] : [ground],
        shadows: false,
        environment: {
          skyTop: [0, 0, 0],
          skyHorizon: [0, 0, 0],
          sunColor: [0, 0, 0],
          ambient: [0.02, 0.02, 0.02],
          fogDensity: 0,
        },
      });
      mirrors.render(e, hdr, renderer.screenInputs());
      e.copyTextureToBuffer({ texture: hdr }, { buffer, bytesPerRow }, [width, height]);
    });
    await buffer.mapAsync(GPUMapMode.READ);
    const data = new Float16Array(buffer.getMappedRange()).slice();
    buffer.unmap();
    return (x: number, y: number, c = 0) => data[(y * bytesPerRow) / 2 + x * 4 + c];
  }
  async function destroy() {
    mirrors.destroy();
    mirrors.destroy();
    renderer.destroy();
    hdr.destroy();
    buffer.destroy();
    await device.queue.onSubmittedWorkDone();
    check(!memory.status().count, "Reflection resources remained allocated");
  }
  return { draw, destroy, mirrors, memory };
}

export async function checkReflections(device: GPUDevice) {
  for (const inverted of [false, true]) await reflection(device, inverted);
}
async function reflection(device: GPUDevice, invertedDepth: boolean) {
  const { draw, destroy, mirrors } = setup(device, invertedDepth);
  try {
    const original = await draw("off");
    for (const mode of ["full", "half"] as const) {
      const reflected = await draw(mode);
      const state = mirrors.inspect();
      const estimate = reflectionSize(width, height, mode);
      check(
        state.valid &&
          state.pyramidBytes === estimate.pyramidBytes &&
          state.hitBytes === estimate.hitBytes,
        "Reflection size mismatch",
      );
      let found = 0;
      for (let y = height - 1; y > height * 0.73; y--) {
        for (let x = 0; x < width; x++) {
          const r = reflected(x, y);
          if (r > 1) {
            check(Math.abs(x - width / 2) < 22, "Reflection outside the mirror projection");
            check(reflected(x, y, 1) < 0.55, "Mirror changed the reflection hue");
            found++;
          }
          check(Number.isFinite(r) && r >= 0, "Invalid reflection brightness");
          check(reflected(x, y, 3) === 1, "Alpha was overwritten");
        }
      }
      check(found > 180, `Insufficient red reflection coverage in ${mode}: ${found}`);
      check(
        original(91, 105) < 0.05 && reflected(91, 105) > 2,
        "Missing reflection over the dark floor",
      );
      check(reflected(91, 55) === original(91, 55), "The emissive object was tinted");
      check(reflected(91, 0) === original(91, 0), "Sky was tinted");
      const ray = await mirrors.sample(91, 105);
      check(ray.confidence > 0.65 && ray.delta[0] > 2, "Missing trace at center");
      check((await draw(mode, 0.9))(91, 105) < 0.05, "Rough surface reflected an image");
      check((await draw(mode, 0.07, false))(91, 105) < 0.05, "Disappearing geometry left a ghost");
    }
    await draw("off");
    check(
      !mirrors.inspect().hitBytes && !mirrors.inspect().pyramidBytes,
      "Disabled reflection retained surfaces",
    );
  } finally {
    await destroy();
  }
}

export async function checkReflectionOrthographic(device: GPUDevice) {
  const position = [0, 4, 4] as const;
  for (const invertedDepth of [false, true]) {
    const viewProjection = multiply(
      orthographic(-3.3, 3.3, -2.3, 2.3, 0.1, 40, invertedDepth),
      lookAt(position, [0, 0.4, 0]),
    );
    const { draw, destroy } = setup(device, invertedDepth, {
      position,
      viewProjection,
      invertedDepth,
    });
    try {
      const pixels = await draw("full");
      // A parallel projection has the same horizontal footprint for lamp and reflection.
      for (const x of [78, 91, 104]) {
        check(pixels(x, 92) > 2, `Orthographic reflection missed mirror at ${x}`);
      }
      for (const x of [73, 109]) {
        check(pixels(x, 92) < 0.2, `Orthographic reflection widened the lamp at ${x}`);
      }
    } finally {
      await destroy();
    }
  }
}

import { Catalog } from "@crystal/agent";
import { reflectionOperations } from "@crystal/reflections/agent";
import { TemporalUpscaler } from "@crystal/taa";
import { SceneView } from "@crystal/view";

export async function checkReflectionGraph(device: GPUDevice) {
  const memory = new Memory();
  const temporal = new TemporalUpscaler(device, { memory });
  const view = new SceneView(device, "rgba8unorm", {
    surfaceData: true,
    memory,
    shadowSize: 4,
    temporal,
  });
  const mirrors = new Reflections(device, { memory });
  const unregister = mirrors.attach(view);
  const target = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const render = (encoder: GPUCommandEncoder) =>
    view.render(encoder, target.createView(), { camera: eye, width, height, batches: [] });
  const catalog = new Catalog();
  const remove = catalog.install(reflectionOperations(mirrors));
  const read = catalog.connect(["read"]),
    admin = catalog.connect(["write", "debug"]);
  try {
    const initial = view.graph.inspect().passes;
    check(initial.join("|") === "Forward|Screen reflections|TSR|Grade", "Wrong reflection order");
    submitCommands(device, render);
    const before = mirrors.inspect();
    check(
      before.width === 122 && before.height === 85 && before.rayWidth === 61,
      "Reflections not at scene resolution",
    );
    check((await read.invoke("reflections.stats", {})).ok, "Missing statistics");
    check(!(await read.invoke("reflections.set", {})).ok, "Unrestricted settings");
    check(!(await read.invoke("reflections.sample", { x: 1, y: 1 })).ok, "Unrestricted sample");
    check(
      !(await admin.invoke("reflections.set", { mode: "other" })).ok,
      "Invalid settings accepted",
    );
    check(
      !(await admin.invoke("reflections.sample", { x: 122, y: 0 })).ok,
      "Invalid pixel accepted",
    );
    check((await admin.invoke("reflections.sample", { x: 121, y: 84 })).ok, "Border sample failed");
    check(
      (await admin.invoke("reflections.set", { mode: "full", strength: 0.43 })).ok,
      "Valid settings rejected",
    );
    view.graph.select({ resolution: "performance" });
    submitCommands(device, render);
    check(mirrors.inspect().rayWidth === 92, "Changing quality failed");
    let failed = false;
    try {
      submitCommands(device, (e) => {
        render(e);
        throw Error("cancel");
      });
    } catch {
      failed = true;
    }
    check(
      failed && !mirrors.inspect().valid && mirrors.inspect().frame === 2,
      "Cancelled frame leaked into statistics",
    );
    submitCommands(device, render);
    check(
      (await admin.invoke("reflections.set", { mode: "off" })).ok,
      "Cannot disable reflections",
    );
    check(mirrors.inspect().hitBytes === 0, "Hit texture retained");
    unregister();
    check(
      !view.graph.inspect().passes.includes("Screen reflections"),
      "Unregistration did not restore graph",
    );
    submitCommands(device, render);
  } finally {
    remove();
    unregister();
    mirrors.destroy();
    view.destroy();
    target.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Leaked reflection targets");
  }
}

export async function reflectionReservation(device: GPUDevice) {
  const tiny = new Memory({ vram: 100 });
  const view = new SceneView(device, "rgba8unorm", { surfaceData: true, shadowSize: 2 });
  const target = device.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const effect = new Reflections(device, { memory: tiny });
  const detach = effect.attach(view);
  try {
    let message = "";
    try {
      submitCommands(device, (encoder) =>
        view.render(encoder, target.createView(), { width, height, camera: eye, batches: [] }),
      );
    } catch (e) {
      if (e instanceof Error) message = e.name;
    }
    check(
      message === "BudgetError" && tiny.status().count === 0,
      "Reflection budget denial leaked",
    );
    effect.configure({ mode: "off" });
    submitCommands(device, (encoder) =>
      view.render(encoder, target.createView(), { width, height, camera: eye, batches: [] }),
    );
    const isolated = new Reflections(device);
    const detachAgain = () => isolated.attach(view);
    let caught = false;
    try {
      detachAgain();
    } catch {
      caught = true;
    }
    check(caught, "Attaching two reflection passes should be rejected");
    isolated.destroy();
  } finally {
    detach();
    effect.destroy();
    view.destroy();
    target.destroy();
  }
}

export async function reflectionConfigConsistency(device: GPUDevice) {
  const { draw, mirrors, destroy } = setup(device);
  try {
    await draw("half");
    mirrors.configure({ strength: 0.3 });
    check(!mirrors.inspect().valid, "Old samples presented as current settings");
    let failed = false;
    try {
      await mirrors.sample(0, 1);
    } catch {
      failed = true;
    }
    check(failed, "Old samples remained accessible");
  } finally {
    await destroy();
  }
}
