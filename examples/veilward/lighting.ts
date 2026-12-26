import type { Vec3 } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import { daylight } from "@crystal/sky";
import { type Cast, finishing } from "./cast.ts";
import { clamp } from "./combat/path.ts";
import type { Encounter } from "./combat/world.ts";
import { foeSpecs } from "./foes/index.ts";
import { skyFlash } from "./rain/index.ts";

export const weather = {
  ...daylight,
  sunDirection: [-0.611, 0.943, -0.365],
  sunIntensity: 5.33,
  clouds: { ...daylight.clouds, coverage: 0.75, density: 16 },
} as const;
export const mist = {
  layers: [
    { density: 0.0101, falloff: 0.009 },
    { density: 0.007, height: -9, falloff: 0.14 },
  ],
  color: [0.097, 0.221, 0.229] as Vec3,
  sun: 0.09,
  distance: 215,
};

export function conditions(s: Encounter, { hero }: Cast) {
  const pulse = skyFlash(hero.time) * 0.72;
  const lightning = 1 + pulse * 0.17;
  const direct = 1 + pulse * 0.12;
  const flash = clamp(1 - (s.tick - s.flash) / 28);
  const title = s.phase === "title";
  const center: Vec3 = title ? [0, 3, 21] : [hero.position[0], 4, hero.position[2] + 7];
  return {
    environment: {
      sunColor: [4.812 * direct, 4.289 * direct, 3.651 * direct] as Vec3,
      ambient: [0.216 * lightning, 0.311 * lightning, 0.319 * lightning] as Vec3,
      shadowCenter: center,
      shadowRadius: 37.8,
      shadowBias: 0.000114,
      exposure: 0.883,
    },
    fog: mist,
    ao: { radius: 1.03, intensity: 1.14 },
    post: {
      threshold: 1.008,
      bloom: 0.12 + flash * 0.068,
      exposure: 1.02,
      saturation: 1.03,
      contrast: 1.018,
      sharpness: 0.125,
      vignette: title ? 0.32 : 0.23,
    },
  };
}
function bulb(position: Vec3, color: Vec3, intensity: number, radius: number): Light {
  return { type: "point", position, color, intensity, radius };
}
const lamps: Light[] = [];
for (const x of [-5.74, 5.74])
  for (const z of [-26.851, -21.033, 22.194, 27.853])
    lamps.push(bulb([x, 1.9, z], [1, 0.433, 0.083], 5.16, 5.53));
const teal: Vec3 = [0.028, 0.76, 0.93];
const gold: Vec3 = [1, 0.41, 0.087];
export function lanterns(s: Encounter, { hero, foes }: Cast, tip: Vec3) {
  const [x, y, z] = hero.position;
  const lights = lamps.slice();
  const burst = hero.action === "burst";
  const blade = hero.action?.startsWith("attack") ?? false;
  lights.push(bulb(tip, teal, burst ? 8 : blade ? 2.46 : 0.39, burst ? 6 : 2.76));
  if (s.phase === "victory" && !finishing(s)) {
    const angle = hero.yaw;
    const spot = (a: number, r: number, h: number): Vec3 => [
      x + r * Math.sin(a + angle),
      h,
      z + r * Math.cos(a + angle),
    ];
    lights.push(bulb(spot(0.71, 1.63, 2.26), gold, 6.71, 5.28));
    lights.push(bulb(spot(-0.82, 1.83, 1.45), teal, 2.63, 5.01));
    return lights;
  }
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
