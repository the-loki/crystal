import { Catalog } from "@crystal/agent";
import { submitCommands } from "@crystal/gpu";
import { BudgetError, Memory } from "@crystal/resources";
import { Atmosphere, daylight, type SkyOptions } from "@crystal/sky";
import { skyOperations } from "@crystal/sky/agent";

function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}

const air = { ...daylight, clouds: false, horizon: "planet" as const };
const diffuse = { ...air, multipleScattering: 1 };
const desert = { ...diffuse, dustOpticalDepth: 0.09, dustHeight: 1800 };

export async function checkDiffuseSky(device: GPUDevice) {
  const memory = new Memory();
  const sky = new Atmosphere(device, { width: 192, memory });
  const update = (options: SkyOptions) =>
    submitCommands(device, (encoder) => sky.update(encoder, options));
  try {
    update(air);
    const base = memory.status().vram.used;
    const single = await sky.readPixels();
    update(diffuse);
    const second = await sky.readPixels();
    const peak = (v: Float32Array) => v[2];
    check(
      peak(second.data) > peak(single.data) * 1.06,
      "Diffuse sky did not receive scattered light",
    );
    await device.queue.onSubmittedWorkDone();
    const stats = sky.inspect();
    check(
      stats.multipleScattering === 1 && stats.diffuseBytes > 0 && stats.diffuseUpdates === 1,
      "Missing diffuse LUT diagnostics",
    );
    check(memory.status().vram.used === base + stats.diffuseBytes, "Missing diffuse LUT ticket");
    update({
      ...diffuse,
      sunDirection: [0, 0.03, -1],
      position: [10, 3300, 20],
      multipleScattering: 0.5,
    });
    check(
      sky.inspect().diffuseUpdates === 1,
      "Flight, sun or output strength rebuilt the diffuse LUT",
    );
    update(desert);
    check(sky.inspect().diffuseUpdates === 2, "Dust did not refresh diffuse scattering");
    const low = await sky.readPixel(87, 45);
    update({ ...desert, ground: [0.79, 0.77, 0.75] });
    check(
      sky.inspect().diffuseUpdates === 3,
      "Changed ground bounce reused stale diffuse transport",
    );
    const high = await sky.readPixel(87, 45);
    check(high.color[0] > low.color[0], "Ground bounce could not illuminate the horizon");
    update(air);
    await device.queue.onSubmittedWorkDone();
    check(
      sky.inspect().diffuseBytes === 0 && memory.status().vram.used === base,
      "Dormant sky retained the diffuse LUT",
    );
    const restored = await sky.readPixels();
    check(
      single.data.every((v, i) => v === restored.data[i]),
      "Diffuse transport changed the default path",
    );
    update(diffuse);
    const repeat = await sky.readPixels();
    check(
      second.data.every((v, i) => v === repeat.data[i]),
      "Diffuse transport was non-deterministic",
    );
    sky.invalidate();
    update(diffuse);
    check(sky.inspect().diffuseUpdates === 5, "Abandoned diffuse table was reused");
  } finally {
    sky.destroy();
    await device.queue.onSubmittedWorkDone();
    check(memory.status().count === 0, "Diffuse scattering retained its ticket");
  }
}

export async function checkOpticalBoundaries(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 128 });
  const catalog = new Catalog();
  const edits: SkyOptions[] = [];
  const remove = catalog.install(skyOperations(sky, "sky", (options) => edits.push(options)));
  try {
    const write = catalog.connect(["write"]);
    check(
      (await write.invoke("sky.set", desert)).ok && edits[0]?.dustHeight === 1800,
      "Missing atmospheric controls",
    );
    check(!(await write.invoke("sky.set", { dustHeight: -1 })).ok, "Invalid dust accepted");
    const cases: SkyOptions[] = [
      {
        ...desert,
        dustOpticalDepth: 2,
        dustHeight: 250,
        rayleigh: 8,
        mie: 12,
        ground: [1, 1, 1] as const,
      },
      { ...desert, sunDirection: [0, -0.006, -1] as const, position: [0, 80000, 0] as const },
      { ...desert, sunIntensity: 0, eclipse: { progress: 0.5 } },
      { ...desert, dustOpticalDepth: 0, rayleigh: 0, mie: 0, ozone: 0 },
    ];
    for (const options of cases) {
      submitCommands(device, (encoder) => sky.update(encoder, options));
      const { data } = await sky.readPixels();
      check(
        data.every((v) => Number.isFinite(v) && v >= 0),
        "Non-finite radiance at optical limits",
      );
      if (options.sunIntensity === 0 || options.rayleigh === 0)
        check(
          data.slice(0, 128 * 4).every((v, i) => i % 4 === 3 || v === 0),
          "Unlit medium emitted daylight",
        );
    }
  } finally {
    remove();
    sky.destroy();
  }
}

export async function checkDiffuseBudget(device: GPUDevice) {
  const memory = new Memory({ vram: 264000 });
  const sky = new Atmosphere(device, { width: 128, memory });
  const update = (options: SkyOptions) =>
    submitCommands(device, (encoder) => sky.update(encoder, options));
  try {
    update(air);
    const before = memory.status().vram.used;
    try {
      update(desert);
      throw Error("Diffuse scattering exceeded the budget");
    } catch (error) {
      if (!(error instanceof BudgetError)) throw error;
    }
    check(
      sky.inspect().valid && memory.status().vram.used === before,
      "Failed switch discarded the valid sky",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkTwilightSky(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 512 });
  const update = (options: SkyOptions) =>
    submitCommands(device, (encoder) => sky.update(encoder, options));
  try {
    const dusk = {
      ...desert,
      dustOpticalDepth: 0.036,
      sunRadius: 0.038,
      sunDirection: [0, -0.06, -1] as const,
    };
    update(dusk);
    const sun = await sky.readPixel(128, 126);
    const shadow = await sky.readPixel(384, 126);
    const top = await sky.readPixel(128, 3);
    check(sun.color[0] > sun.color[2], "The twilight horizon lost the solar glow");
    check(
      shadow.color[2] > 0.01 && shadow.color[2] > shadow.color[0],
      "Earth shadow lacks cool sky fill",
    );
    check(top.color[2] > top.color[0], "The twilight zenith lost its blue cast");
    update({ ...dusk, sunIntensity: 0 });
    const dark = await sky.readPixel(384, 126);
    check(dark.color[2] < 0.1 * shadow.color[2], "Twilight ignored the light intensity");
  } finally {
    sky.destroy();
  }
}

export async function checkThinDust(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 256 });
  async function zenith(dustHeight: number) {
    const settings = {
      ...air,
      rayleigh: 0,
      mie: 0,
      ozone: 0,
      sunDirection: [0, 1, 0] as const,
      anisotropy: 0,
      dustOpticalDepth: 0.5,
      dustHeight,
    };
    submitCommands(device, (encoder) => sky.update(encoder, settings));
    const value = await sky.readPixel(0, 0);
    return value.color[1];
  }
  try {
    // Looking straight up, the combined solar and view column is constant.
    const reference = (9.4 * 0.98 * 0.5 * 0.956 * Math.exp(-0.5)) / (4 * Math.PI);
    for (const height of [250, 800, 2000, 8000]) {
      const value = await zenith(height);
      check(
        Math.abs(value / reference - 1) < 0.015,
        "Dust brightness depends on layer thickness at equal column depth",
      );
    }
    check(sky.inspect().diffuseBytes === 0, "Single scattering allocated a diffuse table");
  } finally {
    sky.destroy();
  }
}

export async function checkAirTransitions(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 512 });
  async function panorama(options: SkyOptions) {
    submitCommands(device, (encoder) =>
      sky.update(encoder, {
        ...air,
        position: [0, 3300, 0],
        sunDirection: [0, 0.08, -1],
        ...options,
      }),
    );
    return (await sky.readPixels()).data;
  }
  try {
    const clear = await panorama({});
    for (const delta of [{ dustOpticalDepth: 1e-7 }, { multipleScattering: 1e-6 }]) {
      const faint = await panorama(delta);
      let max = 0;
      for (let i = 0; i < clear.length; i++)
        max = Math.max(max, Math.abs(faint[i] - clear[i]) / (clear[i] + 0.02));
      check(max < 0.01, `Fading in weather caused a discontinuity of ${max}`);
    }
  } finally {
    sky.destroy();
  }
}
