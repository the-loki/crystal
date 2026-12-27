import { Catalog } from "@crystal/agent";
import { camera } from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { Memory } from "@crystal/resources";
import { Atmosphere, daylight } from "@crystal/sky";
import { AerialClouds } from "@crystal/sky/aerial";
import { aerialOperations } from "@crystal/sky/agent";
import { SceneView } from "@crystal/view";
import { createStandardView } from "@crystal/view/standard";

function check(ok: boolean, reason: string) {
  if (!ok) throw Error(reason);
}

export async function checkAerialView(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 128, noiseSize: 32 });
  const memory = new Memory();
  const catalog = new Catalog();
  const effect = new AerialClouds(device, sky, { mode: "half", memory });
  const remove = catalog.install(aerialOperations(effect));
  const width = 153,
    height = 91,
    format = "rgba8unorm";
  const settings = { sky, shadowSize: 16 };
  const view = createStandardView(device, format, {
    ...settings,
    foreground: true,
    resolution: "quality",
  });
  const plain = new SceneView(device, format, { ...settings, sampleDepth: true });
  const target = device.createTexture({
    format,
    size: [width, height],
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const position = [8000, 1900, -4200] as const;
  const eye = camera({ position, target: [8000, 1900, -4201], aspect: width / height, far: 50000 });
  const draw = (v: SceneView) =>
    submitCommands(device, (encoder) => {
      sky.update(encoder, { ...daylight, position });
      v.render(encoder, target.createView(), {
        camera: eye,
        width,
        height,
        batches: [],
        shadows: false,
        environment: sky.environment(),
      });
    });
  try {
    const detach = effect.attach(view);
    const plan = view.graph.inspect().passes;
    check(
      plan.slice(-5).join() === "Height fog,Aerial clouds,Foreground,TSR,Grade",
      "Aerial clouds were applied outside the HDR pipeline",
    );
    draw(view);
    check(
      effect.inspect().width === 102 && effect.inspect().attached,
      "Aerial layer ignored scaled scene dimensions",
    );
    const read = catalog.connect(["read"]),
      write = catalog.connect(["write"]);
    check(
      (await read.invoke("sky.aerial.stats")).ok &&
        !(await read.invoke("sky.aerial.set", { mode: "off" })).ok,
      "Aerial permissions failed",
    );
    check(
      !(await write.invoke("sky.aerial.set", { steps: 128 })).ok,
      "Agent accepted excessive ray steps",
    );
    check(
      (await write.invoke("sky.aerial.set", { mode: "full", steps: 24 })).ok,
      "Agent could not configure aerial clouds",
    );
    view.graph.select({ resolution: "native", fog: "off", ao: "off" });
    draw(view);
    const state = effect.inspect();
    check(
      state.settings.steps === 24 && state.rayWidth === width && !state.layerBytes,
      "Aerial quality retained a stale layer",
    );
    detach();
    detach();
    await device.queue.onSubmittedWorkDone();
    check(
      !view.graph.inspect().passes.includes("Aerial clouds") &&
        !effect.inspect().attached &&
        !memory.status().count,
      "Unloading clouds retained a graph pass or its resources",
    );
    effect.attach(plain);
    detach();
    check(
      plain.graph.inspect().passes.join() === "Forward,Aerial clouds,Grade",
      "Non-temporal cloud pass was misplaced",
    );
    draw(plain);
    effect.destroy();
    check(
      !plain.graph.inspect().passes.includes("Aerial clouds"),
      "Destroyed cloud pass stayed attached",
    );
    draw(plain);
  } finally {
    remove();
    effect.destroy();
    target.destroy();
    plain.destroy();
    view.destroy();
    sky.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Aerial view leaked resources");
  }
}
