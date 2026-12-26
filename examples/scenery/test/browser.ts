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
