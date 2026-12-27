import type { Vec3 } from "@crystal/geometry";
import { type Flight, wrap } from "../flight/state.ts";
import { trainAt } from "../rail/traffic.ts";
import { world } from "../relic/placement.ts";
import { bearing } from "./route.ts";
import type { Journal } from "./trials.ts";

export const gauge = [149, 95, 41] as const;
export const sounder = { start: 205, end: 990, half: 25, low: 71, high: 86, speed: 172 };
export const lock = { gate: 725, start: 1300, end: 1540, half: 32, low: 27, high: 84, speed: 90 };
export const exposureTicks = 45;
export const transect = {
  id: "transect",
  title: "贴水测深",
  code: "F05",
  prompt: "贴水加力，直穿泉口岩塔",
  approach: [4912, 77, 11104],
  position: [5736, 77, 10472],
  heading: Math.atan2(824, 632),
} as const;
const entry = world(1015, 56, 67);
const exit = world(-405, 56, 67);
export const spillway = {
  id: "spillway",
  title: "闸道制停",
  code: "F06",
  prompt: "穿过泄洪闸，在出口区停稳",
  approach: entry,
  position: exit,
  heading: bearing(entry, exit),
} as const;
export const convoy = {
  id: "convoy",
  title: "重载追踪",
  code: "F07",
  prompt: "对准列车中段，持续扫描",
  approach: [-3084, 601, -5472],
  position: [-3084, 450, -6464],
  heading: 0,
} as const;
const platform: Vec3 = [-10912, gauge[0], 7882];
const falls: Vec3 = [-10819, 36, 7908];
export const prism = {
  id: "prism",
  title: "虹雾采光",
  code: "F08",
  prompt: "分三层高度，悬停拍摄水雾",
  approach: platform,
  position: falls,
  heading: bearing(platform, falls),
} as const;

type Run = { approach: Vec3; heading: number };

export function transit(task: Run, along: number, across: number, y: number): Vec3 {
  const [x, , z] = task.approach,
    c = Math.cos(task.heading),
    s = Math.sin(task.heading);
  return [x + s * along + c * across, y, z - c * along + s * across];
}
export function corridor(task: Run, at: Vec3) {
  const x = at[0] - task.approach[0],
    z = at[2] - task.approach[2];
  const c = Math.cos(task.heading),
    s = Math.sin(task.heading);
  return { along: x * s - z * c, across: x * c + z * s };
}

export function sweep(j: Journal, f: Flight, a: Vec3, b: Vec3) {
  const from = corridor(transect, a).along;
  const { along, across } = corridor(transect, b);
  const { start, end, half, low, high, speed } = sounder;
  if (f.speed < speed || along <= from || Math.abs(across) > half || b[1] < low || b[1] > high)
    return false;
  if (from < start && along >= start) j.entry = 1;
  if (!j.entry) return false;
  j.progress = (along - start) / (end - start);
  return true;
}

export function halt(j: Journal, f: Flight, a: Vec3, b: Vec3) {
  const from = corridor(spillway, a).along;
  const { along, across } = corridor(spillway, b);
  const { gate, start, end, half, low, high, speed } = lock;
  if (Math.abs(across) > half || b[1] < low || b[1] > high || along > end || along < gate)
    return false;
  if (from < gate && along >= gate && f.speed >= speed) j.entry = 1;
  if (!j.entry || along < from - 0.1) return false;
  if (along < start && f.speed < 2) return false;
  const settled = along >= start && f.speed < 2 && Math.abs(f.climb) < 1.7;
  j.entry = settled ? j.entry + 1 : 1;
  j.progress = 0.72 * Math.min(1, (along - gate) / (start - gate)) + (0.28 * (j.entry - 1)) / 60;
  return true;
}

function stable(f: Flight, at: Vec3, mark: Vec3, max: number) {
  return (
    Math.hypot(at[0] - mark[0], at[2] - mark[2]) <= max && f.speed < 6 && Math.abs(f.climb) < 4
  );
}

export function tracking(j: Journal, f: Flight, at: Vec3, time: number, locked: boolean) {
  const [x, y, z] = trainAt(time, 12).position;
  j.subject = [x, y + 5, z];
  return (
    stable(f, at, convoy.approach, 90) &&
    Math.abs(at[1] - convoy.approach[1]) < 48 &&
    Math.abs(wrap(bearing(at, j.subject) - f.heading)) <= (locked ? 0.21 : 0.084)
  );
}

export function framing(j: Journal, f: Flight, at: Vec3) {
  return (
    j.exposures < gauge.length &&
    stable(f, at, prism.approach, 25) &&
    Math.abs(at[1] - gauge[j.exposures]) <= 10 &&
    Math.abs(wrap(bearing(at, prism.position) - f.heading)) < 0.245
  );
}

export function expose(j: Journal, f: Flight, at: Vec3, scanning: boolean) {
  j.entry = scanning && framing(j, f, at) ? j.entry + 1 : 0;
  if (j.entry >= exposureTicks) {
    j.exposures++;
    j.entry = 0;
  }
  j.progress = (j.exposures + j.entry / exposureTicks) / gauge.length;
}
