import { multiply, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { act, type HeroAction } from "./actions.ts";
import { catchBlade } from "./stance.ts";

export interface HeroInput {
  position: Vec3;
  yaw: number;
  time: number;
  speed?: number;
  distance?: number;
  action?: HeroAction;
  phase?: number;
  weight?: number;
  previous?: { action: HeroAction; phase: number };
}
type Matrix = Float32Array;
const zero: Vec3 = [0, 0, 0];
export const lengths = { thigh: 0.443, shin: 0.432, sole: 0.104, upper: 0.304, elbow: 0.327 };
export const bladeTip: Vec3 = [0.059, 1.13, 0];

function frame(parent: Matrix, offset: Vec3, rotation?: Vec3) {
  return multiply(parent, transform(offset, rotation));
}
function origin(matrix: Matrix): Vec3 {
  return [matrix[12], matrix[13], matrix[14]];
}
function clamp(value: number) {
  return Math.max(0, Math.min(1, value));
}
function smooth(value: number) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}
function mix(from: number, to: number, t: number) {
  return from + (to - from) * t;
}
function gait(input: HeroInput) {
  const speed = input.speed ?? 0;
  const run = smooth((speed - 1.6) / 3.6);
  const weight = smooth(speed / 1.2);
  const stride = 1.36 + run * 1.66;
  const cycle = (input.distance ?? input.time * speed) / stride;
  const pulse = Math.cos(cycle * Math.PI * 2);
  return { weight, run, stride, cycle, pulse };
}

function step({ weight, run, stride, cycle }: ReturnType<typeof gait>, side: number) {
  const t = cycle + (side > 0 ? 0 : 0.5);
  const phase = t - Math.floor(t);
  const support = 0.52 - run * 0.234;
  const swing = clamp((phase - support) / (1 - support));
  const lift = Math.sin(Math.PI * swing) ** 2;
  const z = stride * (support / 2 - phase + smooth(swing));
  return {
    x: side * (0.181 - weight * 0.082),
    y: lift * (0.105 + run * 0.152) * weight,
    z: mix(side * 0.16, z, weight),
    pitch: lift * weight * (0.28 + 0.54 * run) * Math.cos(Math.PI * swing),
    toe: side * (0.17 - weight * 0.139),
  };
}
type Step = ReturnType<typeof step>;

function moving(input: HeroInput) {
  const walk = gait(input);
  const { weight, run, pulse } = walk;
  const breath = Math.sin(input.time * 2.85);
  const stride = pulse * weight;
  const tension = run * weight;
  const sway = Math.sin(walk.cycle * Math.PI * 2) * weight;
  return {
    left: step(walk, 1),
    right: step(walk, -1),
    height: 0.936 - 0.042 * stride ** 2 + 0.004 * breath + 0.024 * tension,
    sway: sway * 0.016 - 0.021 * (1 - weight),
    offset: 0,
    turn: 0,
    belt: 0,
    spine: [
      0.08 + 0.22 * tension + 0.012 * breath,
      0.21 - 0.247 * stride,
      -0.035 * sway - 0.037 * (1 - weight),
    ] as Vec3,
    head: [
      -0.058 - 0.15 * tension - 0.018 * breath,
      -0.25 + 0.155 * stride,
      0.028 * sway + 0.026,
    ] as Vec3,
    leftArm: [0.12 + stride * (0.56 + 0.38 * run), -0.21, 0.287] as Vec3,
    leftBend: -0.86 - 0.47 * tension + 0.247 * stride,
    rightArm: [0.29 - (0.46 + 0.21 * run) * stride + 0.24 * tension, 0.08, -0.31] as Vec3,
    rightBend: -0.77 - 0.3 * tension - 0.131 * stride,
    blade: [
      -0.44 + 0.023 * breath + 0.1 * tension,
      -1.97 - 0.52 * tension - 0.25 * stride,
      0.27,
    ] as Vec3,
  };
}
export type Motion = ReturnType<typeof moving>;
function state(input: HeroInput) {
  const base = moving(input);
  function sample(action: HeroAction, phase: number) {
    if (action === "idle" || action === "walk" || action === "run") {
      const speed = action === "idle" ? 0 : action === "walk" ? 1.6 : 5.6;
      return moving({ ...input, speed, distance: (speed > 4 ? 3.02 : 1.36) * phase });
    }
    return act(
      moving({ ...input, speed: 0 }),
      action,
      action === "guard" ? phase - Math.floor(phase) : clamp(phase),
    );
  }
  const { action, previous, weight = 1 } = input;
  const phase =
    input.phase ??
    (action === "walk"
      ? (input.distance ?? input.time * 1.6) / 1.36
      : action === "run"
        ? (input.distance ?? input.time * 5.6) / 3.02
        : action === "guard"
          ? input.time / 1.5
          : 0);
  const a = previous ? sample(previous.action, previous.phase) : base;
  const b = action ? sample(action, phase) : base;
  if (weight >= 1) return b;
  if (weight <= 0) return a;
  const blend = (p: Vec3, q: Vec3): Vec3 => [
    mix(p[0], q[0], weight),
    mix(p[1], q[1], weight),
    mix(p[2], q[2], weight),
  ];
  for (const key of ["height", "sway", "offset", "belt", "leftBend", "rightBend"] as const)
    b[key] = mix(a[key], b[key], weight);
  for (const key of ["spine", "head", "leftArm", "rightArm", "blade"] as const)
    b[key] = blend(a[key], b[key]);
  const arc = b.turn - a.turn;
  b.turn = a.turn + Math.atan2(Math.sin(arc), Math.cos(arc)) * weight;
  for (const leg of ["left", "right"] as const) {
    for (const key of ["x", "y", "z", "toe", "pitch"] as const)
      b[leg][key] = mix(a[leg][key], b[leg][key], weight);
  }
  if (action === "guard" && previous?.action !== "parry" && previous?.action !== "guard")
    catchBlade(b, weight);
  return b;
}

function leg(root: Matrix, hip: Matrix, step: Step, side: number) {
  const base: Vec3 = [side * 0.093, 0, 0];
  const dx = step.x - base[0] - hip[12];
  const drop = hip[13] - lengths.sole - step.y;
  const dz = step.z - hip[14];
  const length = Math.hypot(dx, drop, dz);
  const angle = Math.atan2(-dz, Math.hypot(dx, drop));
  const { thigh: a, shin: b, sole } = lengths;
  const upper = Math.acos(
    Math.max(-1, Math.min(1, (length ** 2 + a * a - b * b) / (2 * a * length))),
  );
  const lower = Math.acos(
    Math.max(-1, Math.min(1, (length ** 2 + b * b - a * a) / (2 * b * length))),
  );
  const thigh = frame(multiply(root, hip), base, [angle - upper, 0, Math.atan2(dx, drop)]);
  const shin = frame(thigh, [0, -a, 0], [upper + lower, 0, 0]);
  const ankle = frame(shin, [0, -b, 0]);
  const foot = frame(root, [step.x, step.y + sole, step.z], [step.pitch, step.toe, 0]);
  foot[12] = ankle[12];
  foot[13] = ankle[13];
  foot[14] = ankle[14];
  return { thigh, shin, foot, sole: transformPoint(foot, [0, -sole, 0]) };
}
function arm(chest: Matrix, side: number, rotation: Vec3, bend: number) {
  const pivot: Vec3 = [side * 0.244, 0.473, 0];
  const upper = frame(chest, pivot, rotation);
  const shoulder = frame(chest, pivot, [
    rotation[0] * 0.48,
    rotation[1] * 0.48,
    rotation[2] * 0.62,
  ]);
  const fore = frame(upper, [0, -lengths.upper, 0], [bend, 0, 0]);
  const fist = frame(fore, [0, -lengths.elbow, 0]);
  return { shoulder, upper, fore, fist };
}

export function pose(input: HeroInput) {
  const move = state(input);
  const heading = input.yaw + move.turn;
  const root = transform(input.position, [0, heading, 0]);
  let height = move.height;
  for (const [side, step] of [
    [1, move.left],
    [-1, move.right],
  ] as const) {
    const dx = step.x - side * 0.093 - move.sway;
    const reach =
      (lengths.thigh + lengths.shin - 0.001) ** 2 - dx ** 2 - (step.z - move.offset) ** 2;
    height = Math.min(height, Math.sqrt(Math.max(0.01, reach)) + lengths.sole + step.y);
  }
  const local = transform([move.sway, height, move.offset]);
  const hip = multiply(root, local);
  const jacket = frame(local, zero, move.spine);
  const torso = multiply(root, jacket);
  const head = multiply(
    frame(torso, [0, 0.606, 0.018], move.head),
    transform(zero, zero, [0.88, 0.934, 0.909]),
  );
  const left = leg(root, local, move.left, 1),
    right = leg(root, local, move.right, -1);
  const l = arm(torso, 1, move.leftArm, move.leftBend);
  const r = arm(torso, -1, move.rightArm, move.rightBend);
  const [elevation, azimuth, roll] = move.blade;
  const aim = frame(transform(origin(r.fist), [0, heading + azimuth, 0]), zero, [
    Math.PI / 2 - elevation,
    0,
    0,
  ]);
  const blade = frame(aim, zero, [0, roll, 0]);
  const sockets = {
    tip: transformPoint(blade, bladeTip),
    grip: origin(r.fist),
    chest: transformPoint(torso, [0, 0.417, 0]),
    core: transformPoint(torso, [0, 0.413, 0.175]),
    feet: [left.sole, right.sole] as const,
  };
  const bones = {
    hip: move.belt ? frame(hip, zero, [-1.916 * move.belt, 0, 0.449 * move.belt]) : hip,
    torso,
    head,
    blade,
    cape: root,
    leftThigh: left.thigh,
    leftShin: left.shin,
    leftFoot: left.foot,
    rightThigh: right.thigh,
    rightShin: right.shin,
    rightFoot: right.foot,
    leftShoulder: l.shoulder,
    leftUpper: l.upper,
    leftFore: l.fore,
    leftFist: l.fist,
    rightShoulder: r.shoulder,
    rightUpper: r.upper,
    rightFore: r.fore,
    rightFist: r.fist,
  };
  return { bones, sockets, jacket };
}
export function heroSockets(input: HeroInput) {
  return pose(input).sockets;
}
export type HeroSockets = ReturnType<typeof heroSockets>;
export type Bone = keyof ReturnType<typeof pose>["bones"];
