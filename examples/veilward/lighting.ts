import type { Vec3 } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import { daylight } from "@crystal/sky";
import { type Cast, portrait } from "./cast.ts";
import { clamp } from "./combat/path.ts";
import type { Encounter } from "./combat/world.ts";
import { foeSpecs } from "./foes/index.ts";
import { state } from "./foes/motion.ts";
import { skyFlash } from "./rain/index.ts";
import { ease } from "./seals/gold.ts";
import { lanternPosts } from "./temple/lights.ts";

export const weather = {
  ...daylight,
  sunDirection: [0.54, 0.748, 0.94],
  sunIntensity: 5.33,
  clouds: { ...daylight.clouds, coverage: 0.75, density: 16 },
} as const;
const mist = {
  layers: [
    { density: 0.0094, falloff: 0.009 },
    { density: 0.011, height: -0.4, falloff: 0.72 },
  ],
  start: 2.6,
  distance: 145,
  anisotropy: 0.3,
  lightRadius: 0.49,
  lights: 1.2,
  tileSize: 14,
  slices: 56,
};

export function conditions(s: Encounter, { hero, foes }: Cast) {
  const close = s.phase === "victory" ? ease(0, 68, hero.time * 60 - s.ended) : 0;
  const storm = s.stage === "warden" ? state(foes[5]).open * (1 - close) : 0;
  const pulse = skyFlash(hero.time) * 0.72;
  const lightning = 1 + pulse * 0.17;
  const direct = 1 + pulse * 0.12;
  const flash = clamp(1 - (s.tick - s.flash) / 28);
  const title = s.phase === "title";
  const loss = s.phase === "down" ? ease(0, 0.98, hero.phase ?? 0) : 0;
  const [x, , z] = hero.position;
  const center: Vec3 = title ? [0, 3, 21] : [x, 4, z + 7];
  const span = title ? 0 : ease(4, 21, z) * ease(43, 27, z);
  const shrine = ease(31, 44, z);
  const sunColor: Vec3 = [
    (8.96 - 5.22 * span - 1.73 * shrine - 4.37 * storm) * direct,
    (6.39 - 1.61 * span - 1.51 * shrine - 0.96 * storm) * direct,
    (4.31 + 1.07 * span - 0.73 * shrine + 4.22 * storm) * direct,
  ];
  return {
    storm,
    environment: {
      sunColor,
      ambient: [0.158 * lightning, 0.207 * lightning, (0.267 + 0.126 * storm) * lightning] as Vec3,
      shadowCenter: center,
      shadowRadius: 37.8,
      shadowBias: 0.000114,
      exposure: 0.883,
    },
    fog: {
      ...mist,
      color: [
        0.028 + 0.009 * storm,
        0.075 + 0.04 * span,
        0.128 + 0.057 * span + 0.108 * storm,
      ] as Vec3,
      sun: 0.45 - 0.19 * span - 0.16 * shrine + 0.134 * storm,
    },
    ao: { radius: 1.03, intensity: 1.14 },
    post: {
      threshold: 1.008,
      bloom: 0.12 + flash * 0.068,
      exposure: 1.02,
      saturation: 1.03 - 0.339 * loss,
      contrast: 1.018,
      sharpness: 0.125,
      vignette: title ? 0.32 : 0.23 + 0.209 * loss,
    },
  };
}
function bulb(position: Vec3, color: Vec3, intensity: number, radius: number): Light {
  return { type: "point", position, color, intensity, radius };
}
const teal: Vec3 = [0.028, 0.76, 0.93];
const gold: Vec3 = [1, 0.41, 0.087];
export function lanterns(s: Encounter, { hero, foes }: Cast, tip: Vec3) {
  const [x, y, z] = hero.position;
  const lights: Light[] = [];
  for (const { glass } of lanternPosts) {
    // Match the emission phase at the center of the lamp glass.
    const phase = (glass[0] + glass[1] * 0.73) * 1.09;
    const power = 0.921 + 0.083 * Math.sin(hero.time * 4.41 + phase);
    lights.push(bulb(glass, gold, power * 18.4, 7.14));
  }
  const burst = hero.action === "burst";
  const blade = hero.action?.startsWith("attack") ?? false;
  if (portrait(s)) {
    const lift = hero.phase ?? 0;
    const angle = hero.yaw;
    const spot = (a: number, r: number, h: number): Vec3 => [
      x + r * Math.sin(a + angle),
      h,
      z + r * Math.cos(a + angle),
    ];
    if (s.phase === "down") {
      const flash = ease(0.89, 0.04, lift);
      lights.push(bulb(tip, teal, 0.039 + 0.466 * flash, 2.68));
      lights.push(
        bulb(
          spot(2.67, 1.66, y + 1.07 + flash * 0.937),
          [1, 0.106, 0.049],
          5.7 + 12.4 * flash,
          4.86,
        ),
      );
      lights.push(bulb(spot(-2.33, 1.44, y + 0.767), teal, 1.63, 3.44));
      return lights;
    }
    const flare = ease(0.45, 0.67, lift) * ease(1, 0.67, lift);
    const gleam = 0.39 + 3.8 * ease(0.17, 0.6, lift) + 12 * flare;
    lights.push(bulb(tip, teal, gleam, 4.83));
    lights.push(bulb(spot(1.31, 1.79, 2.63), gold, 17.3, 5.28));
    lights.push(bulb(spot(-1.18, 1.53, 1.72), teal, 5.61, 5.01));
    return lights;
  }
  lights.push(bulb(tip, teal, burst ? 8 : blade ? 2.46 : 0.39, burst ? 6 : 2.76));
  if (s.phase === "title") {
    lights.push(bulb([x + 0.4, 1.55, z - 0.68], teal, 0.96, 2.5));
    lights.push(bulb([x - 0.87, 2.17, z - 0.91], gold, 1.88, 3.4));
    return lights;
  }
  if (s.tick - s.riposte < 18 || hero.action === "heal" || burst)
    lights.push(bulb([x, y + 1.56, z], burst ? teal : gold, 8.37, 5.24));
  for (const [i, foe] of foes.entries()) {
    if (!foe.visible || foe.dead) continue;
    const strength =
      foe.action === "storm" || foe.action === "shoot" || foe.action === "awaken" ? 7.26 : 0.91;
    const [fx, fy, fz] = foe.position;
    if (foe.hit) {
      const { radius, kind } = foeSpecs[i];
      const reach = (radius + 0.34) / Math.max(0.84, Math.hypot(fx - x, fz - z));
      const height = kind === "guard" ? 1.14 : 1.79;
      const contact: Vec3 = [fx + (x - fx) * reach, fy + height, fz + (z - fz) * reach];
      lights.push(bulb(contact, gold, 49 * foe.hit ** 2, 2.53 + radius));
    }
    lights.push(
      bulb([fx, fy + 1.81, fz], foe.stage === 2 ? [1, 0.081, 0.045] : gold, strength, 3.81),
    );
  }
  return lights;
}
