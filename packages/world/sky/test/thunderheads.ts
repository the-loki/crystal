import { submitCommands } from "@crystal/gpu";
import type { Vec3 } from "@crystal/renderer";
import { Atmosphere, type CloudOptions, daylight } from "@crystal/sky";

function check(ok: boolean, message: string) {
  if (!ok) throw Error(message);
}

const light = {
  ...daylight,
  horizon: "planet" as const,
  sunDirection: [0.12, 0.24, -1] as const,
  sunTint: [1, 0.925, 0.825] as const,
  sunIntensity: 9.3,
  sunRadius: 0.038,
  mie: 0.72,
  ozone: 1.3,
  multipleScattering: 1,
  dustOpticalDepth: 0.036,
  ground: [0.27, 0.17, 0.09] as const,
  time: 18,
};
const bank = {
  base: 2230,
  thickness: 4370,
  steps: 56,
  scale: 1.42,
  density: 8.7,
  convection: 1,
  cirrus: 0.16,
  distance: 97000,
  coverage: 0.34,
  offset: [2200, 2200] as const,
  wind: [25, 4] as const,
};

function setup(device: GPUDevice, width: number) {
  const sky = new Atmosphere(device, { width });
  async function shot(position: Vec3, options: CloudOptions, time = light.time) {
    const clouds = { ...bank, ...options };
    submitCommands(device, (e) => sky.update(e, { ...light, time, position, clouds }));
    return (await sky.readPixels()).data;
  }
  return { sky, shot };
}

export async function checkCloudOpticalDepth(device: GPUDevice) {
  const { sky, shot } = setup(device, 1024);
  try {
    const pixels = await shot([11245, 1457.5, 19.5], {
      coverage: 0.57,
      density: 11.6,
      thickness: 3960,
      scale: 1.12,
    });
    // The solar disc lies behind a dense bank, so its HDR multiplier should
    // not reveal residual transmission from the early ray termination.
    let trans = 0;
    for (let y = 216; y < 221; y++)
      for (let x = 273; x < 278; x++) trans += pixels[(y * 1024 + x) * 4 + 3];
    check(trans / 25 < 0.000035, "The solar disc shone through an opaque bank");
  } finally {
    sky.destroy();
  }
}

export async function checkTallCloudBands(device: GPUDevice) {
  const width = 2048;
  const { sky, shot } = setup(device, width);
  try {
    const clouds = { coverage: 0.25, thickness: 5100, base: 2020 };
    const pixels = await shot([-2660, 830, 3485], clouds);
    const climb = await shot([-2660, 831, 3485], clouds);
    const luminance = (i: number, data = pixels) =>
      0.21 * data[i] + 0.72 * data[i + 1] + 0.07 * data[i + 2];
    let across = 0,
      down = 0,
      sparks = 0;
    for (let y = 284; y < 466; y++) {
      for (let x = 185; x < 697; x++) {
        const i = 4 * (y * width + x),
          l = luminance(i);
        const next = luminance(i, climb);
        if (Math.abs(l - next) / ((l + 1) * (next + 1)) > 0.08) sparks++;
        across += Math.abs(l - 0.5 * (luminance(i - 4) + luminance(i + 4)));
        down += Math.abs(l - 0.5 * (luminance(i - 4 * width) + luminance(i + 4 * width)));
      }
    }
    check(sparks <= 5, "Cloud self-shadowing flashed during a one-metre climb");
    check(
      across > 500 && down < across * 1.45,
      "Tall cloud walls lost detail or developed horizontal stripes",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkCloudFade(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 512 });
  async function alpha(multipleScattering: number) {
    const state = {
      ...light,
      multipleScattering,
      clouds: bank,
      position: [1740, 800, 8100] as const,
    };
    submitCommands(device, (encoder) => sky.update(encoder, state));
    return (await sky.readPixels()).data;
  }
  try {
    const single = await alpha(0);
    const faint = await alpha(1e-7);
    let total = 0;
    for (let i = 3; i < single.length; i += 4) total += Math.abs(faint[i] - single[i]);
    check(total < 1, "Very faint diffuse light abruptly changed the whole cloud silhouette");
  } finally {
    sky.destroy();
  }
}

function coverageChange(a: Float32Array, b: Float32Array) {
  let change = 0;
  for (let i = 3; i < a.length; i += 4) change += Math.abs(a[i] - b[i]);
  return (4 * change) / a.length;
}

export async function checkStormStructure(device: GPUDevice) {
  const { sky, shot } = setup(device, 512);
  const eye = [-2660, 830, 3485] as const;
  const updraft = { coverage: 0.27, thickness: 5540, base: 2020 };
  const storm = { ...updraft, storm: 1 };
  try {
    const fair = await shot(eye, updraft, 0);
    const before = sky.inspect();
    const wall = await shot(eye, storm, 0);
    const after = sky.inspect();
    check(coverageChange(fair, wall) > 0.045, "Storm did not reshape the cloud bank");
    check(
      after.storm === 1 &&
        after.atmosphereUpdates === before.atmosphereUpdates &&
        after.diffuseUpdates === before.diffuseUpdates &&
        after.cloudBytes === before.cloudBytes &&
        after.noiseBuilds === before.noiseBuilds,
      "Storm changed air transport or allocated another volume",
    );
    check(
      wall.every((v) => Number.isFinite(v) && v >= 0),
      "Invalid storm radiance",
    );
    const facing = await shot(eye, { ...storm, wind: [-25, -4] }, 0);
    check(coverageChange(wall, facing) > 0.007, "A changing wind did not turn the anvil");
    const advected = await shot(eye, storm, 8);
    const offset = await shot(eye, { ...storm, offset: [2400, 2232] }, 0);
    check(coverageChange(advected, offset) < 0.00002, "Storm cloud drift lost its world anchor");
    const repeat = await shot(eye, storm, 0);
    check(
      wall.every((v, i) => v === repeat[i]),
      "Rewinding a storm produced a different sky",
    );
    const faint = await shot(eye, { ...storm, storm: 0.000001 }, 0);
    check(
      coverageChange(fair, faint) < 0.0001,
      "The first sign of a storm changed cloud coverage abruptly",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkStormHorizon(device: GPUDevice) {
  const width = 2048;
  const { sky, shot } = setup(device, width);
  try {
    const eye = [15727.5, 4965, -12235] as const;
    const pixels = await shot(eye, {
      storm: 1,
      coverage: 0.31,
      density: 10,
      thickness: 4090,
      scale: 1.12,
    });
    const dip = Math.acos(6360000 / (6360000 + eye[1]));
    const horizon = Math.floor(0.5 * width * (0.5 + dip / Math.PI));
    let transmission = 0,
      step = 0;
    // This part of the cloud wall is opaque. A planetary horizon passing
    // behind it should not produce a coherent blue stripe in the foreground.
    for (let x = 240; x < 390; x++) {
      const j = 4 * (horizon * width + x);
      transmission += pixels[j + 3];
      step += pixels[j + 2] - pixels[j + 2 + 4 * width];
    }
    check(transmission / 150 < 0.002, "The cloud bank no longer hides the horizon");
    check(
      Math.abs(step) / 150 < 0.005,
      "The air behind an opaque cloud leaked into its foreground",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkStormAscent(device: GPUDevice) {
  const width = 2048;
  const { sky, shot } = setup(device, width);
  try {
    const overcast = { storm: 1, coverage: 0.46, base: 1590, thickness: 4100 };
    const before = await shot([820, 5855, -3960], overcast);
    const climb = await shot([820, 5856, -3960], overcast);
    const tone = (data: Float32Array, i: number) =>
      1 / (1 + 0.21 * data[i] + 0.72 * data[i + 1] + 0.07 * data[i + 2]);
    let spikes = 0;
    for (let y = 517; y <= 558; y++) {
      for (let x = 285; x < 803; x++) {
        const i = (width * y + x) * 4;
        if (Math.abs(tone(before, i) - tone(climb, i)) > 0.08) spikes++;
      }
    }
    check(spikes <= 2, "The distant storm cap flashed during a one-metre climb");
  } finally {
    sky.destroy();
  }
}

export async function checkStormLighting(device: GPUDevice) {
  const width = 512;
  const { sky, shot } = setup(device, width);
  async function irradiance(storm: number, convection: number, above = false) {
    const pixels = await shot([-8800, above ? 7480 : 995, 2270], {
      storm,
      convection,
      coverage: 0.99,
      density: 23,
      base: 1880,
      thickness: 4540,
      cirrus: 0,
    });
    const row = above ? 232 : 24;
    let light = 0,
      trans = 0;
    for (let i = 4 * width * (row - 4); i < 4 * width * (row + 4); i += 4) {
      light += 0.21 * pixels[i] + 0.72 * pixels[i + 1] + 0.07 * pixels[i + 2];
      trans += pixels[i + 3];
    }
    check(trans / (8 * width) < 0.005, "A break in the overcast exposed direct sky light");
    return light / (8 * width);
  }
  try {
    for (const convection of [0, 1]) {
      const calm = await irradiance(0, convection);
      const base = await irradiance(1, convection);
      const top = await irradiance(1, convection, true);
      check(base > 0.01 && base < 0.82 * calm, "The rain base did not deepen under the anvil");
      check(top > 4 * base && top > 2.5 * calm, "The upper ice canopy lost its diffuse skylight");
    }
  } finally {
    sky.destroy();
  }
}

export async function checkStormStandalone(device: GPUDevice) {
  const sky = new Atmosphere(device, { width: 512 });
  async function update(storm: number) {
    const clouds = { ...bank, convection: 0, storm };
    submitCommands(device, (e) => sky.update(e, { ...daylight, clouds }));
    return (await sky.readPixels()).data;
  }
  try {
    const normal = await update(0);
    const before = sky.inspect();
    const wall = await update(1);
    const after = sky.inspect();
    check(
      after.storm === 1 && after.diffuseBytes === 0 && after.noiseBuilds === before.noiseBuilds,
      "The storm required a diffuse table or a second volume",
    );
    check(coverageChange(normal, wall) > 0.04, "A storm required convection or diffuse scattering");
    const gentle = await update(1e-7);
    check(coverageChange(normal, gentle) < 0.0001, "Switching on a storm reshaped the whole sky");
    const restored = await update(0);
    check(
      normal.every((v, i) => v === restored[i]),
      "Disabling the storm left residual light",
    );
  } finally {
    sky.destroy();
  }
}

export async function checkCloudFlash(device: GPUDevice) {
  const { sky, shot } = setup(device, 256);
  const eye: Vec3 = [2000, 1540, 600];
  const overcast = { storm: 0.91, coverage: 0.87 };
  const flash = { position: [2000, 2630, 600] as Vec3, radius: 1950, color: [0.25, 1, 3] as Vec3 };
  try {
    const clear = await shot(eye, overcast);
    const before = sky.inspect();
    const lit = await shot(eye, { ...overcast, flash });
    const after = sky.inspect();
    let up = 0,
      edge = 0;
    for (let i = 0; i < lit.length; i += 4) {
      const delta = lit[i + 2] - clear[i + 2];
      check(lit[i + 3] === clear[i + 3], "A flash changed cloud transmittance");
      check(delta >= 0, "A flash darkened the cloud");
      if (i < 256 * 4 * 20) up += delta;
      if (i > 256 * 4 * 58) edge += delta;
    }
    check(up > 52 && edge < up * 0.01, `Local cloud light did not reach the zenith: ${up}/${edge}`);
    check(
      after.updates === before.updates + 1 && after.atmosphereUpdates === before.atmosphereUpdates,
      "A flash invalidated the wrong lookup table",
    );
    check(after.flash?.radius === flash.radius, "The agent cannot inspect cloud lighting");
    const reset = await shot(eye, overcast);
    check(
      reset.every((v, i) => v === clear[i]),
      "A previous flash remained in the sky",
    );
  } finally {
    sky.destroy();
  }
}
