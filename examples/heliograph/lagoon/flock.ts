import type { Vec3 } from "@crystal/renderer";
import { tau } from "./parts.ts";
import { patrol } from "./patrol.ts";
import type { HeightAt } from "./water.ts";

export const formations = [
  { ...patrol, id: "escort", count: 11 },
  { x: 5530, z: 3410, radius: 192, rate: -0.071, offset: -1.43, id: "shoal", count: 13 },
  { x: 3200, z: 4230, radius: 451, rate: 0.031, offset: 0.41, id: "shelf", count: 15 },
  { x: 1360, z: 4910, radius: 276, rate: -0.052, offset: 0.74, id: "inlet", count: 11 },
  { x: 6640, z: 3620, radius: 320, rate: 0.046, offset: 0.65, id: "east", count: 15 },
  { x: 5150, z: 5730, radius: 334, rate: -0.039, offset: 1.41, id: "south", count: 13 },
] as const;
type Formation = (typeof formations)[number];

export function activeFlocks(heightAt: HeightAt) {
  return formations.filter(({ x, z, radius }) => {
    for (let i = 0; i < 192; i++) {
      const a = (i * tau) / 192;
      const c = Math.cos(a),
        s = Math.sin(a);
      for (let r = radius - 44; r <= radius + 44; r += 11)
        if (heightAt(x + r * c, z + r * s) > -1) return false;
    }
    return true;
  });
}

function slope(x: number) {
  return x > 0 && x < 1 ? 6 * x * (1 - x) : 0;
}

function smooth(x: number) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

// A change between beating and gliding travels from leader to wingtips.
function stroke(line: Formation, i: number, row: number, time: number) {
  const beat = time - row * 0.23 - (i % 2) * 0.04;
  const cycle = beat * 0.88 + line.offset + 0.3 * Math.sin(0.42 * beat);
  const flap = smooth((Math.sin(cycle) + 0.58) / 0.46);
  const angle = 2.72 * tau * beat + 0.29 * Math.sin(0.34 * time + i) + i * 0.21;
  const shoulder = 0.107 + flap * (0.632 * Math.sin(angle) + 0.048 * Math.sin(2 * angle));
  const wrist = 0.081 + flap * (0.215 * Math.sin(angle - 0.64) - 0.24 * Math.cos(angle) - 0.116);
  return { flap, shoulder, wrist, heave: -flap * 0.034 * Math.sin(angle - 0.52) };
}

// The escort gains on the boat from the side, crosses above the bow, then
// returns down the other side of the wake. The skiff keeps its own course.
function route(line: Formation, time: number) {
  if (line.id !== "escort")
    return {
      lag: 0,
      side: 0,
      rate: line.rate,
      drift: 0,
      lift: 6 * smooth((Math.sin(0.11 * time + line.offset) - 0.46) * 1.9),
      climb:
        6 *
        0.11 *
        1.9 *
        slope((Math.sin(0.11 * time + line.offset) - 0.46) * 1.9) *
        Math.cos(0.11 * time + line.offset),
    };
  const omega = tau / 73;
  const phase = (time - 18) * omega;
  const c = Math.cos(phase),
    s = Math.sin(phase);
  const lag = 32 + 48 * s;
  return {
    lag,
    side: 19 * c,
    rate: line.rate - (48 * omega * c) / line.radius,
    drift: -19 * omega * s,
    lift: 8.2 * smooth((39 - lag) / 30),
    climb: (-8.2 * 48 * omega * c * slope((39 - lag) / 30)) / 30,
  };
}

export function flight(line: Formation, i: number, time: number, craft: Vec3) {
  const row = (i + 1) >> 1;
  const arm = i % 2 ? 1 : -1;
  const drift = route(line, time);
  const { flap, shoulder, wrist, heave } = stroke(line, i, row, time);
  const jitter = i * 2.223;
  const across = row * arm * 3.34 + 0.27 * Math.sin(time * 0.55 + jitter);
  const rear = row * (4.16 + 0.25 * arm) + 0.32 * Math.cos(time * 0.42 + jitter);
  const angle =
    line.offset + line.rate * time - (drift.lag + Math.sign(line.rate) * rear) / line.radius;
  const radius = line.radius + drift.side + across;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const x = line.x + c * radius,
    z = line.z + s * radius;
  const speed = radius * drift.rate;
  const heading = Math.atan2(c * drift.drift - s * speed, s * drift.drift + c * speed);
  const alert =
    smooth((272 - Math.hypot(x - craft[0], z - craft[2])) / 214) *
    (1 - smooth((craft[1] - 18) / 26));
  const skim =
    1.93 + 0.48 * Math.sin(time * 0.32 + row * 0.31) + 0.31 * Math.cos(time * 0.25 + jitter);
  const position: Vec3 = [x, skim + 0.24 * flap + heave + drift.lift + 17 * alert, z];
  const bank = Math.atan((drift.rate * Math.abs(speed)) / 9.81);
  const rotation: Vec3 = [
    -0.018 - Math.atan2(drift.climb, Math.abs(speed)),
    heading,
    bank + 0.028 * Math.sin(0.86 * time + jitter),
  ];
  return { position, rotation, shoulder, wrist, flap };
}
