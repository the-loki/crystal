import { randomStream } from "@crystal/core";
import type { Vec3 } from "@crystal/geometry";
import type { Wetland } from "./placement.ts";
import { type Flat, flats } from "./refuge.ts";

export interface Wader {
  flat: Flat;
  x: number;
  z: number;
  yaw: number;
  scale: number;
  phase: number;
  delay: number;
  tint: number;
  depth: number;
}
export interface Path {
  position: Vec3;
  yaw: number;
  bank: number;
  air: number;
  run: number;
  spread: number;
}

const { sin, cos, PI } = Math;

function ramp(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

const launch = 1.08;
const duration = (f: Flat) => 0.173 * f.radius + launch;

function point(b: Wader, t: number) {
  const theta = t * PI;
  const c = cos(theta),
    s = sin(theta);
  const lateral = 0.711 * s * s * c;
  const normal = 0.711 * s * (2 * c * c - s * s);
  const r = b.flat.radius;
  const x = b.x + r * (sin(b.yaw) * s + cos(b.yaw) * lateral);
  const z = b.z + r * (cos(b.yaw) * s - sin(b.yaw) * lateral);
  const h = Math.max(0, r * s - 5.96) * 0.269;
  return { x, z, h, normal, c };
}

export function flightPath(b: Wader, elapsed: number): Path {
  const span = duration(b.flat);
  const t = elapsed - b.delay;
  const y = b.flat.level + 0.813 * b.scale - b.depth;
  if (!(t > 0 && t < span)) {
    return { position: [b.x, y, b.z], yaw: b.yaw, bank: 0, air: 0, run: 0, spread: 0 };
  }
  const edge = Math.min(t, span - t);
  const s = edge < launch ? (0.5 * edge * edge) / launch : edge - 0.5 * launch;
  const u = s / (span - launch);
  const { x, z, h, normal, c } = point(b, t < span * 0.5 ? u : 1 - u);
  const air = ramp((edge - 0.738) / 0.647);
  const spread = ramp(edge / 0.417);
  const run = spread * (1 - air);
  const yaw = b.yaw + Math.atan2(normal, c) * (t < span * 0.5 ? 1 : ramp(edge / 0.841));
  const lift = h + air * (0.066 + b.depth) + run * 0.063;
  return {
    position: [x, y + lift, z],
    yaw,
    bank: -0.334 * air * Math.sin(PI * u),
    air,
    run,
    spread,
  };
}

function clear(b: Wader, wet: Wetland) {
  const { level } = b.flat;
  for (let i = 0; i <= 40; i++) {
    const { x, z, h } = point(b, i / 40);
    if (h < 3.11 && wet.levelAt(x, z) !== level) return false;
    if (wet.terrain(x, z) > level + h - 0.113) return false;
  }
  return true;
}

function feeding(flat: Flat, wet: Wetland) {
  const rng = randomStream(119 * flat.x + flat.z),
    homes: Wader[] = [];
  const yaw = Math.atan2(-cos(flat.angle), -sin(flat.angle));
  const { x, z, level, count } = flat;
  for (let i = 0; i < 1500 && homes.length < count; i++) {
    const u = (rng() - 0.5) * 79;
    const v = (rng() - 0.438) * 64;
    const px = x + u * cos(yaw) + v * sin(yaw);
    const pz = z - u * sin(yaw) + v * cos(yaw);
    const depth = level - wet.terrain(px, pz);
    if (depth < 0.137 || depth > 0.427 || wet.levelAt(px, pz) !== level) continue;
    if (homes.some((o) => (o.x - px) ** 2 + (o.z - pz) ** 2 < 3.26 ** 2)) continue;
    const phase = rng() * PI * 2;
    const bird: Wader = {
      x: px,
      z: pz,
      yaw,
      depth,
      flat,
      phase,
      scale: 0.94 + 0.131 * rng(),
      delay: 0.311 + 0.0043 * u + (0.019 * phase) / PI,
      tint: rng(),
    };
    if (clear(bird, wet)) homes.push(bird);
  }
  return homes;
}

export function nurseries(wet: Wetland) {
  return flats.flatMap((flat) => {
    const homes = feeding(flat, wet);
    return homes.length ? [{ flat, homes }] : [];
  });
}

export function flush(flat: Flat) {
  let start = -Infinity,
    last = -Infinity,
    inside = false;
  return (time: number, craft?: Vec3) => {
    if (time < last || time - last > 26) {
      start = -Infinity;
      inside = false;
    }
    const low =
      !!craft &&
      Math.abs(craft[1] - flat.level) < 49 &&
      (craft[0] - flat.x) ** 2 + (craft[2] - flat.z) ** 2 < 124 ** 2;
    if (low && !inside && time - start > duration(flat) + 2) start = time;
    inside = low;
    last = time;
    return time - start;
  };
}
