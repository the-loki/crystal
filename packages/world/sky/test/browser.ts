import { Catalog } from "@crystal/agent";
import { Fog } from "@crystal/fog";
import { camera } from "@crystal/geometry";
import { submitCommands } from "@crystal/gpu";
import { tracePasses } from "@crystal/graph";
import { Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { Atmosphere, daylight, night, type SkyOptions, sunset } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";

function check(result: boolean, message: string) {
  if (!result) throw Error(message);
}
function rejected(run: () => unknown, kind: new (message?: string) => Error) {
  try {
    run();
  } catch (error) {
    if (error instanceof kind) return;
    throw error;
  }
  throw Error("Expected a sky error");
}
function setup(device: GPUDevice, memory = new Memory()) {
  const sky = new Atmosphere(device, { width: 129, height: 65, noiseSize: 48, memory });
  const passes: string[] = [];
  const update = (options: SkyOptions) => {
    passes.length = 0;
    submitCommands(device, (encoder) =>
      tracePasses(
        () => {},
        () => sky.update(encoder, options),
        {
          encoder,
          write(label) {
            passes.push(label);
            return undefined;
          },
        },
      ),
    );
    return passes.join();
  };
  async function destroy() {
    sky.destroy();
    sky.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Sky leaked its allocation");
  }
  return { sky, memory, update, destroy };
}

export async function checkAtmosphericScattering(device: GPUDevice) {
  const { sky, update, destroy } = setup(device);
  try {
    rejected(() => sky.texture(), Error);
    const clear = { ...daylight, clouds: false };
    check(
      update(clear) === "Sky scattering,Sky panorama",
      "Expected one lookup table and one panorama",
    );
    const texture = sky.texture();
    check(
      Boolean(texture.usage & GPUTextureUsage.TEXTURE_BINDING),
      "Sky is unavailable for probes",
    );
    const top = await sky.readPixel(64, 1);
    const horizon = await sky.readPixel(64, 31);
    check(
      top.color[2] > top.color[0] * 1.5 && top.color[2] > 0.01,
      "Daylight is missing blue scattering",
    );
    check(horizon.color[0] > top.color[0] && top.transmittance === 1, "Missing horizon scattering");
    check(
      update({ ...clear, position: [1, 0, 2], time: 127 }) === "",
      "Clear sky repeated a static update",
    );
    update({ ...sunset, clouds: false });
    const dusk = await sky.readPixel(32, 31);
    check(dusk.color[0] > dusk.color[2] * 1.5, "Sunset did not warm the horizon");
    update({ ...night, clouds: false });
    const dark = await sky.readPixel(64, 1);
    check(dark.color[2] < top.color[2] * 0.3, "Night exceeded daylight");
    const before = sky.inspect().atmosphereUpdates;
    update({ ...clear, mie: 1.7, rayleigh: 0.6 });
    check(
      sky.inspect().atmosphereUpdates === before + 1 && sky.texture() === texture,
      "Atmosphere lookup did not refresh in place",
    );
    const { data, width, height } = await sky.readPixels();
    check(
      width === 129 &&
        height === 65 &&
        data.length === width * height * 4 &&
        data.every((x) => Number.isFinite(x) && x >= 0),
      "Invalid HDR probe pixels",
    );
    check(
      data.some((x) => x > 1),
      "Probe lost HDR radiance",
    );
    rejected(() => update({ sunDirection: [0, 0, 0] }), RangeError);
    rejected(() => update({ clouds: { coverage: 1.1 } }), RangeError);
  } finally {
    await destroy();
  }
}

function delta(a: Float32Array, b: Float32Array) {
  let value = 0;
  for (let i = 3; i < a.length; i += 4) value += Math.abs(a[i] - b[i]);
  return value;
}

export async function checkCloudVolume(device: GPUDevice) {
  const { sky, update, destroy } = setup(device);
  try {
    const weather = { ...daylight, clouds: { coverage: 0.55, steps: 24, wind: [20, 5] as const } };
    const passes = update(weather);
    check(
      passes.includes("Cloud noise") && passes.includes("Sky panorama"),
      "Missing weather preprocessing",
    );
    const { data } = await sky.readPixels();
    const alpha = data.filter((_, i) => i % 4 === 3);
    check(
      alpha.some((a) => a < 0.5) &&
        alpha.some((a) => a > 0.99) &&
        alpha.some((a) => a > 0.1 && a < 0.8),
      "Missing partial cloud transmission",
    );
    check(update(weather) === "", "Static clouds were recomputed");
    check(update({ ...weather, time: 16 }) === "Sky panorama", "Wind rebuilt stable lookups");
    const drift = (await sky.readPixels()).data;
    check(delta(data, drift) > 10, "Wind did not move clouds");
    update({ ...weather, position: [-320, 0, -80] });
    const travel = (await sky.readPixels()).data;
    check(delta(drift, travel) < 1, "Cloud motion is not anchored in world coordinates");
    update({ ...weather, position: [0, 1700, 0] });
    check(
      delta(data, (await sky.readPixels()).data) > 30,
      "Entering the cloud layer did not change depth",
    );
    update({ ...daylight, clouds: false });
    await device.queue.onSubmittedWorkDone();
    check(sky.inspect().cloudBytes === 0, "Disabling clouds retained the 3D noise volume");
    update(weather);
    check(delta(data, (await sky.readPixels()).data) < 0.01, "Weather is not repeatable");
  } finally {
    await destroy();
  }
}

export async function checkSkyBudget(device: GPUDevice) {
  const small = new Memory({ vram: 256 });
  rejected(() => new Atmosphere(device, { memory: small }), BudgetError);
  check(small.status().count === 0, "Failed sky allocation leaked");
  const { sky, memory, update, destroy } = setup(device, new Memory({ vram: 540000 }));
  try {
    update({ clouds: false });
    const baseline = memory.status().vram.used;
    rejected(() => update({ clouds: true }), BudgetError);
    check(
      memory.status().vram.used === baseline && sky.inspect().valid,
      "Weather budget failure displaced a clear sky",
    );
    const marker = Error("Canceled");
    try {
      submitCommands(device, (encoder) => {
        sky.update(encoder, { ...night, clouds: false });
        throw marker;
      });
    } catch (error) {
      if (error !== marker) throw error;
    }
    check(!sky.inspect().valid, "Canceled panorama was reused");
    check(update({ clouds: false }).includes("Sky scattering"), "Canceled LUT reused");
    const pending = sky.readPixel(0, 0);
    sky.destroy();
    check(
      memory.status().vram.pending >= baseline,
      "Sky data released before submitted work completed",
    );
    check((await pending).transmittance === 1, "Destroy interrupted readback");
    rejected(() => update({}), Error);
  } finally {
    await destroy();
  }
}

export async function checkSkyViews(device: GPUDevice) {
  const { sky, update, destroy, memory } = setup(device);
  const first = new Renderer(device, "rgba16float", { memory, sky, motion: true, shadowSize: 16 });
  const second = new Renderer(device, "rgba16float", {
    memory,
    sky,
    sampleDepth: true,
    shadowSize: 16,
  });
  const target = device.createTexture({
    size: [97, 97],
    format: "rgba16float",
    usage: GPUTextureUsage.COPY_SRC | GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const buffer = device.createBuffer({
    size: 8,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const fog = new Fog(device, { memory });
  async function sample(renderer: Renderer, lookAtSun: boolean, x = 48) {
    const environment = sky.environment();
    const direction = environment.sunDirection;
    const eye = camera({
      position: [0, 0, 0],
      target: lookAtSun ? direction : [-direction[0], direction[1], -direction[2]],
      aspect: 1,
      fovY: 0.3,
    });
    submitCommands(device, (encoder) => {
      renderer.render(encoder, target.createView(), {
        camera: eye,
        environment,
        width: 97,
        height: 97,
        msaa: renderer === second,
        shadows: false,
        batches: [],
      });
      fog.render(encoder, target, renderer.screenInputs(), {
        sky: false,
        layers: [{ density: 0.25 }],
      });
      encoder.copyTextureToBuffer({ texture: target, origin: [x, 48] }, { buffer }, [1, 1]);
    });
    await buffer.mapAsync(GPUMapMode.READ);
    const red = new Float16Array(buffer.getMappedRange())[0];
    buffer.unmap();
    return red;
  }
  try {
    update({ ...daylight, clouds: false });
    submitCommands(device, (encoder) => {
      sky.update(encoder, { ...daylight, clouds: false });
      sky.update(encoder, { ...daylight, clouds: false });
      rejected(() => sky.update(encoder, { ...night, clouds: false }), Error);
    });
    const sun = await sample(first, true);
    const outside = await sample(second, false);
    check(sun > outside * 5 && sun > 1, "The solar disk was absent");
    check(sky.inspect().updates === 1, "Views repeated the same panorama update");
    first.destroy();
    check((await sample(second, true)) > outside * 5, "Shared sky was released by another view");
    update({
      ...daylight,
      clouds: false,
      sunRadius: 0.038,
      moonRadius: 0.04,
      eclipse: { progress: 0.5 },
    });
    const center = await sample(second, true),
      rim = await sample(second, true, 62);
    check(center < 0.02 && rim > 0.35, "Totality lost the dark disk or the bright corona");
  } finally {
    fog.destroy();
    first.destroy();
    second.destroy();
    buffer.destroy();
    target.destroy();
    await destroy();
  }
}

export async function checkSkyAgent(device: GPUDevice) {
  const { sky, update, destroy } = setup(device);
  const catalog = new Catalog();
  const edits: SkyOptions[] = [];
  const remove = catalog.install(skyOperations(sky, "air", (options) => edits.push(options)));
  try {
    update({ clouds: false });
    const read = catalog.connect(["read"]),
      write = catalog.connect(["write"]),
      debug = catalog.connect(["debug"]);
    check(
      (await read.invoke("air.stats")).ok && !(await read.invoke("air.sample", { x: 1, y: 1 })).ok,
      "Unexpected sky permissions",
    );
    check((await debug.invoke("air.sample", { x: 1, y: 1 })).ok, "Failed sky sample");
    check(
      !(await write.invoke("air.set", { clouds: { coverage: 2 } })).ok,
      "Invalid cloud settings accepted",
    );
    check(
      (await write.invoke("air.set", { clouds: { coverage: 0.65 } })).ok && edits.length === 1,
      "Missing weather input",
    );
  } finally {
    remove();
    await destroy();
  }
}

export async function checkSkyReuse(device: GPUDevice) {
  const { sky, update, destroy } = setup(device);
  try {
    update(night);
    const light = sky.environment();
    const tweak = { ...night, moonRadius: 0.018, stars: 3 };
    check(update(tweak) === "", "A display-only edit rebuilt the probe texture");
    check(update({ ...tweak, time: 1 }) === "Sky panorama", "Wind did not rebuild the panorama");
    check(sky.environment() === light, "Motion invalidated sky lighting");
    check(
      update({ ...tweak, ground: [0.5, 0.4, 0.3] }) === "Sky panorama",
      "Ground albedo repeated scattering",
    );
    check(
      update(daylight).includes("Sky scattering") && sky.environment() !== light,
      "Sun changes reused night lighting",
    );
  } finally {
    await destroy();
  }
}
export async function checkSkyFirstFrameRetry(device: GPUDevice) {
  const { sky, update, destroy } = setup(device);
  try {
    const encoder = device.createCommandEncoder();
    sky.update(encoder, daylight);
    encoder.finish();
    sky.invalidate();
    check(
      update(daylight).includes("Cloud noise"),
      "Discarded commands marked a noise volume as ready",
    );
    const { data } = await sky.readPixels();
    check(
      data.some((value, index) => index % 4 === 3 && value < 0.5),
      "Retry left the cloud map empty",
    );
  } finally {
    await destroy();
  }
}
export * from "./aerial.ts";
export * from "./aerial-view.ts";
export * from "./curtain.ts";
export { checkSkyLayer } from "./emission.ts";
export * from "./optics.ts";
export * from "./shadows.ts";
export * from "./thunderheads.ts";
export * from "./weather.ts";
