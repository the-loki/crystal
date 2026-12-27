import { Catalog } from "@crystal/agent";
import { Fog } from "@crystal/fog";
import { camera, plane, transform } from "@crystal/geometry";
import { readPixels, submitCommands } from "@crystal/gpu";
import { Renderer } from "@crystal/renderer";
import { BudgetError, Memory } from "@crystal/resources";
import { Atmosphere, type SkyOptions } from "@crystal/sky";
import { cloudShadowOperations } from "@crystal/sky/agent";
import { CloudShadows } from "@crystal/sky/shadows";

function check(value: boolean, reason: string) {
  if (!value) throw Error(reason);
}
function failure(act: () => void, tag: new (message?: string) => Error) {
  try {
    act();
  } catch (e) {
    if (e instanceof tag) return;
    throw e;
  }
  throw Error("Expected a cloud shadow error");
}

const state = {
  sunDirection: [0.16, 0.78, -0.54],
  position: [200, 300, 40],
  clouds: {
    base: 1150,
    thickness: 900,
    density: 14,
    scale: 0.86,
    coverage: 0.62,
    wind: [68, 18],
    convection: 0.51,
  },
} as const satisfies SkyOptions;
function measure(a: Uint8Array, b: Uint8Array) {
  let total = 0,
    increase = 0,
    drop = 0;
  for (let i = 0; i < a.length; i += 4) {
    total += Math.abs(a[i] - b[i]);
    if (a[i] > b[i] + 2) increase++;
    if (a[i] < b[i] - 2) drop++;
  }
  return { total, increase, drop };
}

export async function checkCloudShadowProjection(device: GPUDevice) {
  const memory = new Memory();
  const sky = new Atmosphere(device, { memory, width: 256, noiseSize: 48 });
  const mask = new CloudShadows(device, sky, { memory, size: 128, span: 16000 });
  const fog = new Fog(device, { memory });
  const renderer = new Renderer(device, "rgba16float", {
    memory,
    sampleDepth: true,
    sunFilter: mask,
    shadowSize: 32,
  });
  const mesh = renderer.createMesh(plane(13000, 13000));
  const size = { width: 128, height: 128 };
  const image = device.createTexture({
    size,
    format: "rgba16float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
  const eye = camera({
    position: [0, 8400, 0],
    target: [0, 0, 0],
    up: [0, 0, -1],
    aspect: 1,
    fovY: 1.21,
    near: 4,
    far: 11000,
  });
  const low = new Renderer(device, "rgba8unorm", { memory, sunFilter: mask, shadowSize: 32 });
  const top = low.createMesh(plane(14000, 14000));
  const pixels = device.createTexture({
    size,
    format: "rgba8unorm",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  async function frame(settings: SkyOptions, height = 0) {
    submitCommands(device, (encoder) => {
      sky.update(encoder, settings);
      mask.update(encoder);
      const environment = {
        sunDirection: sky.environment().sunDirection,
        sunColor: [3, 3, 3] as const,
        fogDensity: 0,
      };
      const scene = { camera: eye, ...size, msaa: false, shadows: false, environment };
      renderer.render(encoder, image.createView(), {
        ...scene,
        batches: [{ mesh, instances: [{ model: transform() }] }],
      });
      const sources = renderer.screenInputs();
      check(Boolean(sources.sunFilter), "Missing fog projection");
      fog.render(encoder, image, sources, {
        mode: "volume",
        distance: 9000,
        layers: [{ density: 0.0001 }],
        color: [0, 0, 0],
        shadows: true,
      });
      low.render(encoder, pixels.createView(), {
        ...scene,
        batches: [{ mesh: top, instances: [{ model: transform([0, height, 0]) }] }],
      });
    });
    return (await readPixels(device, pixels)).data;
  }
  const fogField = async () =>
    Promise.all(
      [1, 3, 5, 7, 9].flatMap((x) =>
        [1, 3, 5, 7, 9].map(async (y) => (await fog.readCell(x, y, 48)).scattering[0]),
      ),
    );
  const catalog = new Catalog();
  const off = catalog.install(cloudShadowOperations(mask, "cover"));
  const editor = catalog.connect(["read", "write"]);
  try {
    const under = await frame(state);
    const still = await frame(state);
    check(
      measure(under, still).total === 0 && mask.inspect().builds === 1,
      "Repeated weather changed projection",
    );
    const shadowed = await fogField();
    const above = await frame(state, 2500);
    check(
      (await editor.invoke("cover.set", { strength: 0 })).ok,
      "Cannot disable sunlight filtering",
    );
    const clear = await frame(state);
    const unlit = measure(under, clear);
    check(
      unlit.drop > 300 && unlit.increase === 0,
      "Shadow did not selectively attenuate direct light",
    );
    const brighter = await fogField();
    check(
      brighter.every((v, i) => v >= shadowed[i]) && brighter.some((v, i) => v > shadowed[i]),
      "Fog sunlight ignored cloud coverage",
    );
    check(
      measure(above, await frame(state, 2500)).total === 0,
      "Ground shadow reached above the cloud top",
    );
    mask.configure({ strength: 0.84 });
    const storm = await frame({ ...state, clouds: { ...state.clouds, storm: 0.95 } });
    check(measure(storm, under).total > 9000, "The storm did not reshape ground shadows");
    const wind = await frame({ ...state, time: 30 });
    check(measure(under, wind).total > 9000, "Clouds and ground did not move together");
    const empty = await frame({ ...state, clouds: false });
    check(measure(empty, clear).total === 0, "Stale shadows outlived the cloud volume");
    check(
      !(await editor.invoke("cover.set", { strength: -1 })).ok,
      "Invalid strength was accepted",
    );
    check((await editor.invoke("cover.stats", {})).ok, "Cannot inspect cloud projection");
  } finally {
    off();
    low.destroy();
    top.destroy();
    pixels.destroy();
    mesh.destroy();
    image.destroy();
    renderer.destroy();
    fog.destroy();
    mask.destroy();
    sky.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Projection leaked allocations");
}

export async function checkCloudShadowLifetime(device: GPUDevice) {
  const memory = new Memory(),
    sky = new Atmosphere(device, { memory, width: 256, noiseSize: 32 });
  failure(() => new CloudShadows(device, sky, { size: 0 }), RangeError);
  failure(() => new CloudShadows(device, sky, { steps: 9 }), RangeError);
  failure(() => new CloudShadows(device, sky, { memory: new Memory({ vram: 2 }) }), BudgetError);
  const mask = new CloudShadows(device, sky, { memory, size: 32, steps: 8 });
  try {
    failure(() => mask.check(), Error);
    submitCommands(device, (encoder) => sky.update(encoder, state));
    failure(
      () =>
        submitCommands(device, (encoder) => {
          mask.update(encoder);
          throw Error("Canceled");
        }),
      Error,
    );
    failure(() => mask.check(), Error);
    submitCommands(device, (encoder) => mask.update(encoder));
    mask.check();
    check(mask.inspect().builds === 1, "Failed submission was not retried");
  } finally {
    mask.destroy();
    mask.destroy();
    sky.destroy();
  }
  await device.queue.onSubmittedWorkDone();
  check(memory.status().count === 0, "Cloud rollback leaked");
}
