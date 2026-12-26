import type { Optional } from "@crystal/core";
import type { ParticlePool } from "@crystal/effects";
import { transformPoint, type Vec3 } from "@crystal/geometry";
import { type Controls, rig } from "../craft/motion.ts";
import { wingPoint } from "../craft/wing.ts";
import {
  type Counts,
  cross,
  delta,
  type Edge,
  type HeightAt,
  interpolate,
  kind,
  ramp,
  type Sheet,
  scale,
  unit,
} from "./sheet.ts";
import { residence, wash } from "./wash.ts";

export interface WakeVehicle
  extends Pick<Controls, "throttle" | "boost" | "hover" | "scan" | "bank"> {
  pitch?: number;
  model: Float32Array;
  position: Vec3;
  velocity: Vec3;
}
export interface Sample {
  at: number;
  position: Vec3;
  velocity: Vec3;
  drive: number;
  vapor: number;
  tips: Vec3[];
}
const tip = wingPoint(0.739, 1, true);
const steps = 20;

function sample(v: WakeVehicle, time: number, joints: ReturnType<typeof rig>): Sample {
  const pitch = v.pitch ?? Math.asin(Math.min(1, Math.max(-1, v.model[9])));
  joints.update(v.model, { ...v, time, pitch, gear: 0 });
  const speed = Math.hypot(...v.velocity);
  const drive = Math.min(1, v.throttle * 0.72 + v.boost * 0.59 + v.hover * 0.55 + speed * 0.0014);
  const load = Math.sin(v.bank) ** 2;
  const vapor =
    ramp(60, 185, speed) *
    (0.22 + 0.5 * load + 0.34 * v.boost + 0.25 * ramp(900, 3800, v.position[1]));
  return {
    at: time,
    position: [...v.position],
    velocity: [...v.velocity],
    drive,
    vapor,
    tips: joints.frames.tip.map((axis) => transformPoint(axis, tip)),
  };
}
function between(a: Sample, b: Sample, at: number): Sample {
  const t = Math.min(1, Math.max(0, (at - a.at) / (b.at - a.at)));
  if (t === 1) return b;
  return {
    at,
    position: interpolate(a.position, b.position, t),
    velocity: interpolate(a.velocity, b.velocity, t),
    drive: a.drive + (b.drive - a.drive) * t,
    vapor: a.vapor + (b.vapor - a.vapor) * t,
    tips: a.tips.map((point, i) => interpolate(point, b.tips[i], t)),
  };
}
function ribbons(sheet: Sheet, eye: Vec3, samples: Sample[], now: Sample, state: Counts) {
  for (const side of [0, 1]) {
    let front = now;
    let last: Optional<Edge>;
    for (let i = samples.length - 1; i >= 0; i--) {
      const old = samples[i];
      if (now.at - old.at < 1e-7) continue;
      const point = front.tips[side];
      const center = old.tips[side];
      const along = delta(center, point);
      if (Math.hypot(...along) < 0.001) continue;
      const axis = unit(cross(along, delta(eye, point)), [1, 0, 0]);
      const v = ((now.at - old.at) * 60) / steps;
      const edge: Edge = {
        center,
        span: scale(axis, 0.198 + 0.58 * v + 0.44 * v * v),
        v,
        energy: old.vapor * (1 - ramp(0.18, 1, v)),
      };
      last ??= { center: point, span: scale(axis, 0.18), v: 0, energy: now.vapor };
      if (edge.energy + last.energy > 0.005) {
        sheet.strip(last, edge, kind.vapor, side);
        state.vapor++;
      }
      last = edge;
      front = old;
    }
  }
}

export function history(pool: ParticlePool, heightAt: HeightAt) {
  const joints = rig();
  const samples: Sample[] = [];
  let previous: Optional<Sample>;
  function clear() {
    previous = undefined;
    samples.length = 0;
    pool.update(residence);
  }
  function advance(vehicle: WakeVehicle, time: number, reset: boolean) {
    const now = sample(vehicle, time, joints);
    const dt = previous ? time - previous.at : 0;
    if (
      reset ||
      dt < 0 ||
      dt > 0.35 ||
      (previous && Math.hypot(...delta(now.position, previous.position)) > 6 + dt * 400)
    )
      clear();
    const tick = Math.floor(time * 60 + 1e-8);
    if (previous) {
      for (let k = Math.floor(previous.at * 60 + 1e-8) + 1; k <= tick; k++) {
        pool.update(1 / 60);
        const s = between(previous, now, k / 60);
        wash(pool, heightAt, s, k);
        samples.push(s);
        if (samples.length > steps) samples.shift();
      }
    } else samples.push(now);
    previous = now;
    return { now, partial: Math.max(0, time - tick / 60) };
  }
  function draw(sheet: Sheet, eye: Vec3, now: Sample, state: Counts) {
    ribbons(sheet, eye, samples, now, state);
  }
  return { frames: joints.frames, clear, advance, draw };
}
