import type { FogOptions } from "@crystal/fog";
import { daylight } from "@crystal/sky";

export const coastMist = {
  layers: [
    { density: 0.000472, height: 17, falloff: 0.0044 },
    { density: 0.00021, height: 5, falloff: 0.07 },
  ],
  color: [0.153, 0.281, 0.403],
  sun: 0.018,
  anisotropy: 0.29,
  sky: false,
  start: 28,
  distance: 2900,
} as const satisfies FogOptions;

const evening = {
  sky: {
    ...daylight,
    sunDirection: [-0.674, 0.201, 0.741],
    sunIntensity: 9.4,
    horizon: "planet",
    sunTint: [1, 0.9, 0.79],
    mie: 0.55,
    ozone: 1.36,
    clouds: {
      ...daylight.clouds,
      convection: 0.85,
      cirrus: 0.11,
      distance: 64000,
      coverage: 0.35,
      scale: 1.22,
      base: 2200,
      thickness: 1700,
      density: 12.5,
      steps: 48,
    },
  },
  grade: {
    stops: 0.113,
    kelvin: 6430,
    tint: 0.016,
    toe: 0.527,
    shoulder: 0.727,
    saturation: 1.071,
    bleach: 0.516,
    shadows: [-0.091, 0.056, 0.118],
    highlights: [0.018, 0.016, -0.072],
  },
} as const;

const dawn = {
  sky: {
    ...daylight,
    sunDirection: [0.08, 0.096, -0.98],
    sunIntensity: 9.8,
    sunTint: [1, 0.84, 0.74],
    mie: 1.25,
    anisotropy: 0.72,
    clouds: { ...daylight.clouds, coverage: 0.36, density: 13.5 },
  },
  grade: {
    stops: 0.42,
    kelvin: 6230,
    tint: -0.025,
    toe: 0.54,
    shoulder: 0.49,
    saturation: 1.04,
    bleach: 0.57,
    shadows: [-0.12, 0.035, 0.15],
    highlights: [0.01, 0.035, -0.09],
  },
} as const;

const day = {
  sky: {
    ...daylight,
    sunDirection: [-0.84, 0.637, -0.427],
    sunIntensity: 6.6,
    clouds: { ...daylight.clouds, coverage: 0.42 },
  },
  grade: {
    stops: 0.07,
    kelvin: 6670,
    toe: 0.74,
    shoulder: 0.37,
    saturation: 1.12,
    bleach: 0.53,
    shadows: [-0.1, 0.02, 0.1],
    highlights: [0.04, 0.025, -0.06],
  },
} as const;

export function coastLight(period: string) {
  if (period === "day") return day;
  if (period === "dawn") return dawn;
  return evening;
}
