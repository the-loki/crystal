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
