import type { SkyOptions } from "@crystal/sky";
import { clear, haze, post } from "../atmosphere.ts";
import type { Region } from "./climate.ts";
import { orbit } from "./orbit.ts";

export function waveWind({ rain, sand }: Pick<Region, "rain" | "sand">, time = 0) {
  const gust = 0.5 + 0.3 * Math.sin(0.215 * time) + 0.2 * Math.sin(0.513 * time);
  return 0.18 + gust * 0.32 + rain * 0.34 + sand * 0.16;
}

export function surfaceWeather(region: Region, flash: number, time: number) {
  return [region.rain, flash, region.sand, waveWind(region, time)] as const;
}

export function forecast(region: Region, eclipse: number, transit?: number) {
  const { rain, sand, salt, mist, mineral, banks, blanket } = region;
  const light = orbit(transit === undefined ? region.hour : 17);
  const opening = eclipse * eclipse * (3 - 2 * eclipse);
  const c = clear.clouds;
  const sky = {
    ...clear,
    ...light.sky,
    sunIntensity: clear.sunIntensity * (1 - 0.44 * rain - 0.088 * sand),
    dustOpticalDepth: clear.dustOpticalDepth + 0.149 * sand + 0.014 * mineral,
    mie: clear.mie + 0.36 * salt + 0.47 * mist + 0.37 * rain,
    clouds: {
      ...c,
      coverage: Math.max(
        0,
        c.coverage -
          0.192 * opening +
          0.25 * rain -
          0.084 * sand +
          0.042 * salt -
          0.188 * region.clear +
          0.13 * blanket,
      ),
      cirrus: c.cirrus * (1 - opening) * (1 - 0.8 * rain) * (1 - 0.76 * region.clear),
      base: c.base - 140 * rain,
      thickness: c.thickness + 1720 * rain,
      density: c.density + 1.4 * rain,
      convection: c.convection + 0.1 * rain,
      storm: 0.85 * rain,
    },
    ...(transit !== undefined && { eclipse: { progress: transit, inclination: 0.16 } }),
  } satisfies SkyOptions;
  const fog = {
    ...haze,
    volumes: banks,
    layers: [
      {
        ...haze.layers[0],
        density:
          0.000045 +
          0.000071 * sand +
          0.000016 * mineral +
          0.000023 * mist +
          0.00004 * rain +
          0.000234 * blanket,
      },
      { density: 0.00025 * salt + 0.00018 * mist, height: 8, falloff: 0.023 },
    ],
    sun: haze.sun * (1 - 0.5 * rain - 0.32 * mineral),
    anisotropy: haze.anisotropy + 0.074 * sand - 0.13 * mineral,
  };
  return {
    sky,
    fog,
    darkness: light.darkness,
    post: {
      ...post,
      exposure: post.exposure * light.exposure * (1 + 1.95 * eclipse ** 6 + 0.125 * rain),
      saturation: post.saturation - 0.15 * rain + 0.063 * sand,
      contrast: post.contrast + 0.052 * mist + 0.064 * rain,
      temperature: 0.047 * sand - 0.058 * rain - 0.021 * mist,
    },
  };
}
