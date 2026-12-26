import { openGPU } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";
import { Memory } from "@crystal/resources";
import { coastAssets } from "../../saltline/content.ts";
import { templeAssets } from "../../veilward/content.ts";
import { loadScenery } from "../index.ts";

export async function exercise(coast: boolean, broken: boolean) {
  const surface = await openGPU(new OffscreenCanvas(1, 1));
  const { device } = surface;
  const memory = new Memory();
  const renderer = new Renderer(device, "rgba16float", { memory, shadowSize: 32 });
  const source = coast ? coastAssets : templeAssets;
  const steps: number[] = [];
  let accepted = false;
  let bytes = 0;
  try {
    const content = await loadScenery(device, renderer, memory, source, (amount) =>
      steps.push(amount),
    );
    try {
      content.mesh(coast ? "cliff" : "rocks");
      content.surface(coast ? "asphalt" : "moss");
      bytes = content.stats.bytes;
      accepted = true;
    } finally {
      content.destroy();
    }
  } catch (e) {
    if (!broken || !(e instanceof TypeError)) throw e;
  } finally {
    renderer.destroy();
    await device.queue.onSubmittedWorkDone();
    surface.destroy();
  }
  if (memory.status().count) throw Error("Unreleased scene assets");
  if (broken === accepted) throw Error("Expected integrity enforcement");
  if (!broken && (steps.length !== Object.keys(source).length || steps.at(-1) !== 1 || bytes <= 0))
    throw Error("Incomplete asset upload");
  return bytes;
}

import { Catalog } from "@crystal/agent";
import { createStage } from "@crystal/scenery/stage";
import { daylight } from "@crystal/sky";
export async function checkStage() {
  const target = await openGPU(new OffscreenCanvas(528, 296));
  const memory = new Memory();
  const stage = createStage(target, memory, { panorama: 256, shadowSize: 512, sky: daylight });
  const catalog = new Catalog();
  const remove = catalog.install(stage.operations());
  const direct = catalog.connect(["read", "write", "debug"]);
  async function invoke(id: string, input: unknown = {}) {
    const result = await direct.invoke(id, input);
    if (!result.ok) throw Error(JSON.stringify(result));
    return result.value as Record<string, unknown>;
  }
  function paint(time: number) {
    target.frame((frame) =>
      stage.render(frame, {
        time,
        batches: [],
        lights: [{ type: "point", position: [0, 2, 0], color: [1, 1, 1], radius: 4, intensity: 1 }],
        camera: {
          position: [0, 0, 0],
          viewProjection: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
        },
      }),
    );
  }
  try {
    paint(1);
    paint(1.017);
    const first = await invoke("stage.probe.stats");
    if (first.bakes !== 1) throw Error("Static environment was rebaked");
    await invoke("stage.lights.set", { lights: [] });
    await invoke("stage.sky.set", { clouds: false, sunDirection: [0, 1, 0.2] });
    paint(1.017);
    if (
      (await invoke("stage.probe.stats")).bakes !== 2 ||
      (await invoke("stage.lights.list")).total !== 0
    )
      throw Error("Weather or light override was ignored");
    const stats = await invoke("stage.graph.stats");
    await invoke("stage.graph.select", {
      selection: { resolution: "quality" },
      revision: stats.revision,
    });
    await invoke("stage.lights.set");
    await invoke("stage.sky.set");
    paint(1.024);
    const reduced = stage.view.size(528, 296);
    if (reduced.width !== 352 || (await invoke("stage.lights.list")).total !== 1)
      throw Error("Scene defaults did not resume");
    await invoke("stage.lights.grid");
    await invoke("stage.tsr.sample", { x: 5, y: 20 });
    if (target.inspect().issues.length) throw Error(JSON.stringify(target.inspect().issues));
  } finally {
    remove();
    stage.destroy();
    stage.destroy();
    await target.device.queue.onSubmittedWorkDone();
    target.destroy();
  }
  if (memory.status().count) throw Error("Stage retained allocations");
}
