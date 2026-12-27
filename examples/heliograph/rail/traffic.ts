import type { Vec3 } from "@crystal/geometry";
import type { TrafficRoute } from "../flight/mobile.ts";
import { ramp } from "../solar/frame.ts";
import { direction, railLength, railPoint } from "./line.ts";

export const pitch = 32,
  wheelbase = 19.4;
export const cars = [
  "cab",
  "power",
  "ore",
  "ore",
  "ore",
  "ore",
  "tank",
  "ore",
  "ore",
  "ore",
  "ore",
  "tank",
  "power",
  "tank",
  "ore",
  "ore",
  "ore",
  "ore",
  "tank",
  "ore",
  "ore",
  "ore",
  "ore",
  "power",
  "cab",
] as const;
export type Kind = (typeof cars)[number];

const west = (cars.length - 1) * pitch + 48,
  east = railLength - 48;
const cruise = 36,
  acceleration = 26,
  dwell = 16;
const running = (east - west) / cruise + acceleration;
const leg = running + dwell;
export const period = 2 * leg;

// Integral of cubic easing keeps acceleration continuous as the consist
// starts, reaches cruising speed and brakes at the opposite station.
function departure(t: number) {
  if (t >= acceleration) return { distance: cruise * (t - acceleration * 0.5), speed: cruise };
  const u = t / acceleration;
  return { distance: cruise * t * u * u * (1 - u * 0.5), speed: cruise * ramp(u) };
}

export function run(time: number) {
  if (!Number.isFinite(time)) throw RangeError("Invalid service time");
  const cycle = (((time - 62) % period) + period) % period;
  const eastbound = cycle < leg;
  const t = eastbound ? cycle : cycle - leg;
  const braking = t > running * 0.5;
  const step = departure(braking ? Math.max(0, running - t) : t);
  const head = eastbound !== braking ? west + step.distance : east - step.distance;
  const speed = step.speed === 0 ? 0 : eastbound ? step.speed : -step.speed;
  const stop = t - running;
  const transfer = ramp(stop, 0, 2) * (1 - ramp(stop, dwell - 2, dwell));
  const amount = ramp(stop, 2, dwell - 2);
  return {
    head,
    speed,
    eastbound,
    fill: eastbound ? 1 - amount : amount,
    loading: eastbound ? 0 : transfer,
    unloading: eastbound ? transfer : 0,
  };
}

export function carPose(head: number, index: number) {
  const s = head - index * pitch;
  const a = railPoint(s - wheelbase / 2),
    b = railPoint(s + wheelbase / 2);
  const position: Vec3 = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
  return { position, rotation: index === cars.length - 1 ? direction(b, a) : direction(a, b) };
}

export function trainAt(time: number, index = 0) {
  if (!Number.isInteger(index) || index < 0 || index >= cars.length)
    throw RangeError("Invalid wagon");
  return carPose(run(time).head, index);
}

const hulls = {
  cab: [
    { center: [0, 4.72, -2.885], size: [7.89, 9.44, 25.21] },
    { center: [0, 3.69, 11.69], size: [7.68, 7.38, 3.94] },
    { center: [0, 2.36, 14.58], size: [6.62, 4.72, 1.84] },
  ],
  power: [{ center: [0, 4.375, 0], size: [7.65, 8.75, 30.6] }],
  ore: [{ center: [0, 4.22, 0], size: [7.92, 8.44, 30.45] }],
  tank: [{ center: [0, 4.37, 0], size: [7.43, 8.74, 30.46] }],
} as const;
export const railTraffic: readonly TrafficRoute[] = cars.map((type, i) => ({
  name: `rail-${type}-${i + 1}`,
  hulls: hulls[type],
  at: (time: number) => trainAt(time, i),
}));
