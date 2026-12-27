import { daylight, type SkyOptions } from "@crystal/sky";
import type { ViewFrame } from "@crystal/view";

export const sun = [0.12, 0.24, -1] as const;
export const clear = {
  ...daylight,
  sunDirection: sun,
  sunTint: [1, 0.925, 0.825],
  sunRadius: 0.038,
  moonRadius: 0.04,
  sunIntensity: 9.3,
  multipleScattering: 1,
  dustOpticalDepth: 0.036,
  dustHeight: 1800,
  ground: [0.27, 0.17, 0.09],
  mie: 0.72,
  ozone: 1.3,
  horizon: "planet",
  clouds: {
    base: 2230,
    thickness: 2480,
    steps: 56,
    scale: 1.12,
    density: 9.4,
    convection: 0.9,
    cirrus: 0.14,
    distance: 97000,
    coverage: 0.21,
    offset: [2200, 2200],
  },
} as const satisfies SkyOptions;

export const haze = {
  distance: 27000,
  tileSize: 16,
  slices: 48,
  shadows: true,
  layers: [{ density: 0.000045, height: 150, falloff: 0.0009 }],
  sun: 0.245,
  anisotropy: 0.55,
  sky: false,
} satisfies ViewFrame["fog"];

export const post = {
  bloom: 0.046,
  threshold: 1.2,
  exposure: 0.867,
  contrast: 1.066,
  saturation: 1.01,
};
