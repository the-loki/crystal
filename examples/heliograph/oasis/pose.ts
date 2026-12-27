import { multiply, transform, type Vec3 } from "@crystal/geometry";
import type { Path, Wader } from "./colony.ts";
import { arm } from "./flamingo.ts";

const { sin, cos, PI } = Math;
export const stride = 26.1;

function tube(body: Float32Array, p: Vec3, q: Vec3, r: number) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    dz = q[2] - p[2];
  const row = Math.hypot(dy, dz),
    x = r / Math.hypot(dx, dy, dz),
    z = r / row;
  const basis = new Float32Array([
    x * row,
    (-x * dx * dy) / row,
    (-x * dx * dz) / row,
    0,
    dx,
    dy,
    dz,
    0,
    0,
    -z * dz,
    z * dy,
    0,
    ...p,
    1,
  ]);
  return multiply(body, basis);
}

function neckPose(body: Float32Array, b: Wader, path: Path, time: number) {
  const phase = time * 1.43 + b.phase;
  const reach = path.spread,
    step = 10;
  const forage = Math.max(0, Math.min(1, (cos(phase) - 0.211) * 1.661)) * (1 - reach);
  const arch = forage * forage * (3 - 2 * forage);
  const drop = 0.813 - b.depth / b.scale - 0.16;
  const nodes: Float32Array[] = [];
  let p: Vec3 = [0, 0.043, 0.213];
  for (let i = 0; i < step; i++) {
    const v = (i + 0.5) / step;
    const curve = 0.34 + 1.097 * cos(2 * PI * v) - 0.113 * sin(phase + v);
    const angle =
      (1 - reach) * (curve + arch * (1.91 + 1.15 * v - curve)) +
      reach * (PI * 0.491 + 0.077 * sin(v * PI * 2 + phase));
    const dy = 0.088 * cos(angle);
    const h = dy + arch * (-drop / step - dy - 0.0043 + 0.041 * (0.5 - v));
    const q: Vec3 = [
      0.069 * v * v * sin(0.73 * phase) * (1 - reach),
      p[1] + h,
      p[2] + 0.088 * sin(angle),
    ];
    const radius = 0.0223 + 0.033 * (1 - v) ** 7 + 0.008 * v ** 9;
    nodes.push(tube(body, p, q, radius));
    p = q;
  }
  const pitch = 0.096 + 1.45 * arch + 0.105 * sin(0.83 * phase);
  const yaw = 0.511 * sin(phase * 0.7) * (1 - reach);
  const head = multiply(body, transform(p, [pitch, yaw, 0]));
  return { neck: nodes, head };
}

function legsPose(body: Float32Array, b: Wader, { air, run, spread }: Path, t: number) {
  const legs = [];
  for (const side of [-1, 1]) {
    const step = sin(stride * t + b.phase) * side;
    const rest = b.tint > 0.649 && side > 0 ? 1 - spread : 0;
    const hip = -0.18 * side * (1 - air) + 1.561 * air + 0.79 * step * run - 0.96 * rest;
    const knee =
      -0.32 * side * (1 - air) - 0.119 * air - 0.77 * Math.max(0, -step) * run + 1.85 * rest;
    const first = multiply(body, transform([side * 0.033, -0.067, -0.026], [hip, 0, 0.032 * side]));
    const next = multiply(first, transform([0, -0.366, 0], [knee, 0, 0]));
    legs.push(first, next);
  }
  return legs;
}

function wingPose(body: Float32Array, b: Wader, path: Path, t: number) {
  const wings: Float32Array[] = [];
  const { spread, run } = path;
  if (!spread) return wings;
  const beat = (2.493 + 0.216 * b.tint) * t * 2 * PI + b.phase;
  const free = (path.position[1] - b.flat.level) / b.scale;
  const bottom = -Math.asin(Math.max(0, Math.min(1, (free - 0.111) / 1.27)));
  const flap =
    1 - path.air * Math.min(1, Math.max(0, (sin(t * 0.987 + b.phase * 0.233) - 0.53) * 4));
  const down = 0.144 + (0.829 + 0.317 * run) * sin(beat) * flap;
  const blend = Math.max(0, 0.24 - Math.abs(down - bottom));
  const angle = Math.max(down, bottom) + (blend * blend) / 0.96;
  const bend = -0.153 + 0.31 * sin(beat - 1.29) * flap;
  const wrist = Math.max(bend, Math.min(0.31, (bottom - angle) * 1.24 - 0.073));
  for (const s of [-1, 1]) {
    const open = [0, s * (1 - spread) * 1.36, s * angle] as const;
    const inner = multiply(
      body,
      transform([s * 0.094, 0.069, 0.034], open, Math.max(0.015, spread)),
    );
    const hand = multiply(
      inner,
      transform([s * arm, 0, 0], [0.07 * cos(beat) * flap, s * 0.067, s * wrist]),
    );
    wings[s < 0 ? 0 : 1] = inner;
    wings[s < 0 ? 2 : 3] = hand;
  }
  return wings;
}

export function articulate(b: Wader, path: Path, t: number, fade = 1) {
  const yaw = path.yaw + (1 - path.spread) * 1.084 * sin(b.phase + 0.21 * t);
  const flat = transform(path.position, [0, yaw, 0], b.scale * fade);
  const body = path.bank ? multiply(flat, transform([0, 0, 0], [0, 0, path.bank])) : flat;
  const { neck, head } = neckPose(body, b, path, t);
  return { body, head, neck, legs: legsPose(body, b, path, t), wings: wingPose(body, b, path, t) };
}
