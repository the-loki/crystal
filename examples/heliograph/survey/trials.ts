import type { Optional } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import { type Flight, wrap } from "../flight/state.ts";
import { trafficSites } from "../traffic/routes.ts";
import {
  convoy,
  expose,
  framing,
  halt,
  prism,
  spillway,
  sweep,
  tracking,
  transect,
} from "./fieldwork.ts";
import { distance } from "./route.ts";

interface Task {
  id: string;
  position: Vec3;
  title: string;
  code: string;
  prompt: string;
  approach: Vec3;
  heading: number;
}
export const contracts = [
  {
    ...trafficSites[0],
    title: "利维坦巡检",
    code: "F01",
    prompt: "在艇侧环飞半圈，观察推进器",
    approach: [-1024, 405, 3180],
    heading: Math.PI / 2,
  },
  {
    ...trafficSites[1],
    title: "风门竞速",
    code: "F02",
    prompt: "保持高度，以全速穿越门架",
    approach: [-2456, 378, -3826],
    heading: 0,
  },
  {
    ...trafficSites[2],
    title: "东港精降",
    code: "F03",
    prompt: "降到圆形停机坪并停稳两秒",
    approach: [8224, 148, -2016],
    heading: Math.PI,
  },
  {
    ...trafficSites[3],
    title: "气象中继",
    code: "F04",
    prompt: "靠近气象球并采集三秒风速",
    approach: [5872, 154, 7474],
    heading: 0,
  },
  transect,
  spillway,
  convoy,
  prism,
] as const satisfies readonly Task[];
export type Site = (typeof contracts)[number]["id"];
export interface Journal {
  selected: number;
  page: number;
  release: number;
  cruise: number;
  intercept: number;
  seals: boolean[];
  stage: "departure" | "cruise" | "align" | "hold";
  start: Vec3;
  progress: number;
  subject?: Vec3;
  exposures: number;
  arc: number;
  entry: number;
}
export function logbook(): Journal {
  return {
    selected: -1,
    page: 0,
    release: 0,
    cruise: 0,
    intercept: 0,
    stage: "cruise",
    start: [0, 0, 0],
    progress: 0,
    seals: contracts.map(() => false),
    arc: 0,
    exposures: 0,
    entry: 0,
  };
}
export function selectedTrial({ selected }: Journal): Optional<(typeof contracts)[number]> {
  return contracts[selected];
}
export function resetPass(j: Journal) {
  j.progress = j.seals[j.selected] ? 1 : 0;
  j.entry = 0;
  j.arc = 0;
  j.exposures = 0;
  delete j.subject;
}
export function enter(j: Journal, site: Site, at: Vec3) {
  j.selected = contracts.findIndex((c) => c.id === site);
  j.start = at;
  j.page = Math.floor(j.selected / 4);
  j.stage = "departure";
  resetPass(j);
}
export function beside([px, y, pz]: Vec3) {
  const [x, , z] = contracts[0].position;
  const r = Math.hypot(px - x, pz - z);
  return r >= 380 && r <= 660 && y >= 345 && y <= 460;
}
function around(j: Journal, center: Vec3, a: Vec3, b: Vec3) {
  const [x, , z] = center;
  if (!beside(a) || !beside(b)) return resetPass(j);
  const angle = ([px, , pz]: Vec3) => Math.atan2(pz - z, px - x);
  j.arc += wrap(angle(b) - angle(a));
  j.progress = Math.abs(j.arc) / Math.PI;
}
function through(j: Journal, [x, , z]: Vec3, a: Vec3, b: Vec3, speed: number) {
  const dz = b[2] - a[2],
    d = Math.sign(dz);
  const from = (a[2] - z) * d,
    to = (b[2] - z) * d;
  if (speed < 160 || Math.abs(dz) < 1 || Math.abs(b[0] - x) > 42 || b[1] < 360 || b[1] > 402)
    return resetPass(j);
  if (from < -115 && to >= -115) j.entry = d;
  if (j.entry !== d || to < -115) return resetPass(j);
  j.progress = (to + 115) / 230;
}
export function receiver([x, y, z]: Vec3, speed: number) {
  const [a, , b] = contracts[3].position;
  const r = Math.hypot(x - a, z - b);
  return r >= 180 && r <= 310 && y >= 124 && y <= 195 && speed < 48;
}

export function sensorLock(
  j: Journal,
  f: Flight,
  at: Vec3,
  director: boolean,
  time: number,
  locked = false,
) {
  if (f.crashed || j.selected < 0 || j.seals[j.selected]) return false;
  switch (contracts[j.selected].id) {
    case "beacon":
      return receiver(at, f.speed);
    case "leviathan":
      return j.stage === "hold" && director && beside(at);
    case "convoy":
      return tracking(j, f, at, time, locked);
    case "prism":
      return framing(j, f, at);
    default:
      return false;
  }
}

export function sampleTrial(j: Journal, f: Flight, a: Vec3, b: Vec3, scanning: boolean) {
  if (j.selected < 0 || j.seals[j.selected]) return false;
  if (f.crashed || distance(a, b) > 6.5) {
    resetPass(j);
    return false;
  }
  const { id, position } = contracts[j.selected];
  switch (id) {
    case "leviathan":
      around(j, position, a, b);
      break;
    case "windgate":
      through(j, position, a, b, f.speed);
      break;
    case "transect":
      if (!sweep(j, f, a, b)) resetPass(j);
      break;
    case "spillway":
      if (!halt(j, f, a, b)) resetPass(j);
      break;
    case "convoy":
      j.entry = scanning ? j.entry + 1 : 0;
      j.progress = j.entry / 96;
      break;
    case "prism":
      expose(j, f, b, scanning);
      break;
    case "eastport": {
      const onDeck =
        Math.hypot(b[0] - position[0], b[2] - position[2]) <= 38 && Math.abs(b[1] - 103.85) < 0.4;
      j.entry = f.grounded && f.speed < 2 && onDeck ? j.entry + 1 : 0;
      j.progress = j.entry / 120;
      break;
    }
    case "beacon": {
      j.entry = scanning && receiver(b, f.speed) ? j.entry + 1 : 0;
      j.progress = j.entry / 180;
      break;
    }
  }
  if (j.progress < 1) return false;
  j.seals[j.selected] = true;
  j.progress = 1;
  return true;
}
