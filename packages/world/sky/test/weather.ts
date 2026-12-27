import { Catalog } from "@crystal/agent";
import { submitCommands } from "@crystal/gpu";
import { Atmosphere, daylight, type SkyOptions } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";

function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}
export async function checkDistantSky(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 256, height: 128, noiseSize: 48 });
  const high = { ...daylight, position: [0, 32000, 0] as const, clouds: false };
  const update = (options: SkyOptions) =>
    submitCommands(device, (encoder) => sky.update(encoder, options));
  try {
    update(high);
    const flat = await sky.readPixel(64, 67);
    const curved = { ...high, horizon: "planet" as const };
    update(curved);
    const rim = await sky.readPixel(64, 67);
    check(rim.color[2] > flat.color[2] * 1.2, "The sky stopped at the local horizontal");
    const weather = {
      ...curved,
      clouds: { ...daylight.clouds, coverage: 0.7, convection: 0.78, distance: 90000 },
    };
    update(weather);
    const clouds = await sky.readPixels();
    check(
      clouds.data.some((v, i) => i % 4 === 3 && v < 0.95),
      "Clouds disappeared above the local draw distance",
    );
    const previous = sky.inspect();
    update({ ...weather, clouds: { ...weather.clouds, cirrus: 0.25 } });
    check(
      sky.inspect().atmosphereUpdates === previous.atmosphereUpdates &&
        sky.inspect().updates > previous.updates,
      "Cloud detail invalidated the scattering table or reused a stale sky",
    );
    update({ ...weather, clouds: { ...weather.clouds, distance: 20000 } });
    const clear = await sky.readPixels();
    check(
      clear.data.every((v, i) => i % 4 !== 3 || v === 1),
      "The cloud range did not clip a distant shell",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkSkyTransit(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 256, height: 128 });
  const update = (options: SkyOptions) =>
    submitCommands(device, (encoder) => sky.update(encoder, options));
  const catalog = new Catalog(),
    edits: SkyOptions[] = [];
  const remove = catalog.install(skyOperations(sky, "sky", (options) => edits.push(options)));
  try {
    const options = {
      ...daylight,
      clouds: false,
      horizon: "planet" as const,
      sunRadius: 0.038,
      moonRadius: 0.04,
    };
    update(options);
    const zenith = await sky.readPixel(64, 1);
    update({ ...options, eclipse: { progress: 0.5 } });
    const total = await sky.readPixel(64, 1);
    check(total.color[2] < zenith.color[2] * 0.3, "The panorama stayed bright in totality");
    check(sky.inspect().obscuration === 1, "Missing full solar obscuration");
    update({ ...options, eclipse: { progress: 0.5 }, moonRadius: 0.019 });
    check(
      Math.abs(sky.inspect().obscuration - 0.25) < 0.0001,
      "Changing disc size did not refresh occlusion",
    );
    update({ ...options, eclipse: { progress: 0.5 }, sunIntensity: 0 });
    check(
      (await sky.readPixel(64, 1)).color.every((c) => c === 0),
      "An unlit eclipse emitted artificial daylight",
    );
    const write = catalog.connect(["write"]);
    const clouds = {
      distance: 80000,
      convection: 0.8,
      cirrus: 0.2,
      storm: 0.75,
      offset: [1400, -800],
    };
    check(
      (
        await write.invoke("sky.set", {
          horizon: "planet",
          eclipse: { progress: 0.48, inclination: 0.1 },
          clouds,
        })
      ).ok && edits.length === 1,
      "The agent cannot configure flight skies",
    );
    check(
      !(await write.invoke("sky.set", { clouds: { storm: 1.2 } })).ok,
      "Invalid storm accepted",
    );
    check(
      !(await write.invoke("sky.set", { eclipse: { progress: 1.1 } })).ok,
      "The agent accepted an invalid eclipse time",
    );
  } finally {
    remove();
    sky.destroy();
  }
}

export async function checkCloudLayers(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 256, height: 128, noiseSize: 64 });
  const cloud = { ...daylight.clouds, coverage: 0.45, distance: 82000, wind: [10, 6] as const };
  async function render(
    clouds: typeof cloud & {
      convection?: number;
      cirrus?: number;
      offset?: readonly [number, number];
    },
    options: SkyOptions = {},
  ) {
    submitCommands(device, (encoder) => sky.update(encoder, { ...daylight, ...options, clouds }));
    const raw = await sky.readPixels();
    check(
      raw.data.every((v) => Number.isFinite(v) && v >= 0),
      "Cloud generator returned invalid radiance",
    );
    return raw.data.filter((_, i) => i % 4 === 3);
  }
  const change = (a: Float32Array, b: Float32Array) =>
    a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0);
  try {
    const legacy = await render(cloud);
    const deck = { ...cloud, convection: 0.82 };
    const lower = await render(deck);
    check(change(legacy, lower) > 100, "Convection did not reshape the cloud bank");
    const layers = { ...deck, cirrus: 0.48 };
    const upper = await render(layers);
    check(
      upper.every((v, i) => v <= lower[i] + 0.001) && change(lower, upper) > 10,
      "Cirrus removed lower clouds or left clear regions unchanged",
    );
    const moved = await render(layers, { time: 10 });
    const same = await render(layers, { position: [-100, 0, -60] });
    check(
      change(moved, await render({ ...layers, offset: [100, 60] })) < 1,
      "Authored offset diverged from the wind shift",
    );
    check(change(moved, same) < 1, "Cloud layers did not share the weather origin");
    check(change(moved, upper) > 10, "Advection left cloud layers stationary");
    check(
      change(upper, await render(layers)) < 0.01,
      "Cloud layers changed when revisiting a position",
    );
    const cirrus = await render({ ...layers, coverage: 0 });
    check(
      cirrus.some((v) => v < 0.97) && cirrus.every((v, i) => v + 0.001 >= upper[i]),
      "Cirrus could not be drawn independently",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkCloudFlight(device: GPUDevice) {
  const width = 1024,
    height = 512;
  const sky = new Atmosphere(device, { width, height, noiseSize: 96 });
  const clouds = {
    steps: 56,
    base: 2230,
    thickness: 2480,
    coverage: 0.21,
    scale: 1.12,
    density: 9.4,
    convection: 0.9,
    cirrus: 0.14,
    distance: 97000,
    offset: [2200, 2200] as const,
  };
  async function flight(y: number) {
    submitCommands(device, (encoder) =>
      sky.update(encoder, { ...daylight, horizon: "planet", position: [1160, y, -1310], clouds }),
    );
    return (await sky.readPixels()).data;
  }
  try {
    const a = await flight(3200),
      b = await flight(3201);
    // Horizontal bands show up as sudden jumps between adjacent rows.
    // Count temporal outliers separately from the change in genuine cloud density.
    const first = 184 * width,
      last = 276 * width;
    let curvature = 0,
      jumps = 0;
    for (let i = first; i < last; i++) {
      const j = i * 4 + 3;
      curvature += Math.abs(a[j] - 0.5 * (a[j - 4 * width] + a[j + 4 * width]));
      if (Math.abs(a[j] - b[j]) > 0.05) jumps++;
    }
    check(curvature / (last - first) < 0.014, "Clouds formed horizontal bands near the horizon");
    check(jumps / (last - first) < 0.0003, "A one-metre climb shifted cloud samples abruptly");
  } finally {
    sky.destroy();
  }
}
