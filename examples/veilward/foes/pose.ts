import { multiply, transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { plus, tau } from "../hero/forge.ts";
import { type FoeInput, mix, type State, smooth, state, swing } from "./motion.ts";

export type { FoeAction, FoeInput } from "./motion.ts";

const guard = { kind: "guard", height: 2.12, radius: 0.47, reach: 2.35 } as const;
const wing = { kind: "wing", height: 2.23, radius: 0.49, reach: 0 } as const;
const warden = { kind: "warden", height: 6.64, radius: 1.35, reach: 5.3 } as const;
export const foeSpecs = [guard, guard, guard, wing, wing, warden] as const;
export type Kind = (typeof foeSpecs)[number]["kind"];
export interface FoeSockets {
  head: Vec3;
  core: Vec3;
  origin: Vec3;
  tip: Vec3;
  left: Vec3;
  right: Vec3;
}
type Matrix = Float32Array;
type Bones = Record<string, Matrix[]>;
const zero: Vec3 = [0, 0, 0];
const sides = [1, -1] as const;

function child(parent: Matrix, origin: Vec3, angles: Vec3 = zero, scale: number | Vec3 = 1) {
  return multiply(parent, transform(origin, angles, scale));
}

function span(a: Vec3, b: Vec3) {
  const [x, y, z] = plus(b, a, -1);
  const pitch = Math.atan2(Math.hypot(z, y), x) - Math.PI / 2;
  const yaw = Math.atan2(z, y);
  return multiply(
    transform(a, [yaw, 0, 0]),
    transform(zero, [0, 0, pitch], [1, Math.hypot(x, y, z), 1]),
  );
}

function feet(move: State, boss: boolean, hip: Matrix, bones: Bones) {
  const scale = boss ? 3.1 : 1;
  const stride = boss ? 1.08 : 1.32;
  const cycle = move.distance / (stride * scale);
  const gait = smooth(0, 0.93, move.speed) * (1 - move.fall);
  const thigh = [],
    shin = [],
    boot = [];
  for (const side of sides) {
    const f = cycle + (side < 0 ? 0.5 : 0),
      t = f - Math.floor(f);
    const lift = Math.sin(Math.PI * smooth(0.55, 1, t));
    const z = stride * (0.275 - t + smooth(0.55, 1, t));
    const toe: Vec3 = [
      side * (boss ? 0.257 : 0.198),
      0.111 + lift * 0.143 * gait + 0.047 * move.fall,
      mix(0.072 * side, z, gait) + move.fall * 0.384,
    ];
    const anchor = transformPoint(hip, [side * 0.149, 0, 0]);
    const knee: Vec3 = [
      side * 0.203,
      (anchor[1] + toe[1]) * 0.48,
      (anchor[2] + toe[2]) * 0.5 + 0.098 + lift * gait * 0.09,
    ];
    thigh.push(span(anchor, knee));
    shin.push(span(knee, toe));
    boot.push(transform(toe, [lift * gait * 0.12 - 0.46 * move.fall, side * 0.14, 0]));
  }
  Object.assign(bones, { thigh, shin, boot });
}

function arms(
  move: State,
  boss: boolean,
  chest: Matrix,
  bones: Bones,
  stroke: ReturnType<typeof swing>,
) {
  const { lift, fall, stagger, alarm } = move;
  const { hand: right, edge, pitch, roll } = stroke;
  const left: Vec3 = [
    mix(0.331, 0.613, lift) + 0.15 * stagger + 0.29 * fall,
    mix((boss ? 0.964 : 1.21) + lift * 1.11, boss ? 0.198 : 0.119, fall),
    mix((boss ? 0.359 : 0.465) + 0.084 * alarm, 0.037, fall),
  ];
  const upper = [],
    fore = [];
  for (const side of sides) {
    const wrist = side === 1 ? left : right;
    const shoulder = transformPoint(chest, [side * (boss ? 0.417 : 0.327), 0.423, 0]);
    const elbow: Vec3 = [
      0.54 * (wrist[0] + shoulder[0]) + 0.142 * side,
      0.5 * (shoulder[1] + wrist[1]) - 0.134 * (1 - fall),
      0.56 * shoulder[2] + 0.44 * wrist[2] - 0.169 * (1 - fall),
    ];
    upper.push(span(shoulder, elbow));
    fore.push(span(elbow, wrist));
  }
  const blade = child(
    child(transform(right, [0, edge, 0]), zero, [Math.PI / 2 - pitch, 0, 0]),
    zero,
    [0, roll, 0],
  );
  const off = transform(left, [
    -1.12 * lift - (boss ? 0.24 : 1.51) * fall,
    0.13 * alarm - 0.08,
    -0.35 * lift,
  ]);
  Object.assign(bones, { upper, fore, blade: [blade], off: [off] });
  return {
    left,
    right,
    tip: transformPoint(blade, [0, boss ? 0.972 : 1.38, 0]),
    origin: transformPoint(off, [0, 0.08, 0.181]),
  };
}

function regalia(move: State, chest: Matrix, bones: Bones, drop: number) {
  const { open, time, lift, alarm, fall } = move;
  const seat = child(chest, [0, 0.14 + drop * 0.4, -0.229], [-0.031 - 0.18 * fall, 0, 0]);
  const radius = 1 + open * 0.062 + alarm * 0.012;
  // The wheel tilts into the ground as the giant topples. Lift the pivot to the lower rim.
  if (fall) seat[13] = Math.max(seat[13], 0.93 * radius * Math.hypot(seat[1], seat[5]) + 0.072);
  const halo = child(seat, zero, [0, 0, time * 0.093 + open * 0.71], radius);
  const wings = [];
  for (const side of sides) {
    for (let i = 0; i < 4; i++) {
      const wave = Math.sin(time * 2.47 + i * 0.69);
      const angle = mix(0.15 + 0.49 * i, 0.48 + 0.51 * i, open) + 0.043 * wave + 0.078 * lift;
      const extent = mix(0.47 + open * (0.283 + 0.048 * wave) + 0.043 * alarm, 0.25, fall);
      const bank = (Math.PI * 0.078 * (1 - open) + 0.041 * wave) * (1 - fall);
      const base = child(
        seat,
        [side * 0.174, -0.014, mix(-0.157, 0.053, fall)],
        [-bank, 0, -side * angle],
      );
      wings.push(
        child(
          base,
          [0, extent, -0.06],
          [0, -side * 0.21, 0],
          [0.57 + 0.51 * open, mix(0.42 + 0.69 * open, 0.414, fall), 0.95 - 0.63 * fall],
        ),
      );
    }
  }
  Object.assign(bones, { halo: [halo], wings });
}

function grounded(move: State, boss: boolean) {
  const { time, speed, distance, stagger, lift, fall, open } = move;
  const stroke = swing(move, boss);
  const { drop, yaw } = stroke;
  const gait = Math.sin((distance * tau) / (boss ? 3.348 : 1.32)) * smooth(0, 1, speed);
  const breathe = Math.sin(time * 2.14) * 0.012;
  const hip = transform([
    0.032 * gait,
    mix((boss ? 1.012 : 0.959) + breathe - drop - 0.032 * gait * gait, 0.352, fall),
    -0.393 * fall,
  ]);
  const chest = child(hip, zero, [
    mix(0.077 + drop * 0.94 - 0.26 * stagger - 0.16 * lift, -1.36, fall),
    yaw - 0.095 * gait,
    0.052 * gait + 0.128 * stagger,
  ]);
  const head = child(
    chest,
    [0, 0.624 + open * 0.04, 0.042],
    [-0.021 - 0.295 * drop - 0.49 * lift, -yaw * 0.59, 0.12 * stagger],
  );
  const bones: Bones = { hip: [hip], chest: [chest], head: [head] };
  bones.pads = sides.map((s) =>
    child(
      chest,
      [s * (boss ? 0.429 : 0.325), 0.474, -0.016],
      [lift * 0.114, 0.028 * s, s * (0.094 + 0.16 * open + 0.11 * lift)],
      [s, 1, 1],
    ),
  );
  feet(move, boss, hip, bones);
  const hands = arms(move, boss, chest, bones, stroke);
  if (boss) regalia(move, chest, bones, drop);
  return {
    bones,
    sockets: {
      ...hands,
      head: transformPoint(head, [0, 0.168, 0.15]),
      core: transformPoint(chest, [0, 0.348, 0.222]),
    },
  };
}

function airborne({ time, evade, fall, stagger, alarm, phase, shot, speed }: State, slot: number) {
  const recoil = smooth(0.59, 0.65, phase) * (1 - smooth(0.65, 0.88, phase)) * shot;
  const beat = Math.sin(time * 4.35 + slot * 0.73) * (1 - fall);
  const rig = transform(
    [0.124 * beat, mix(1.9 + 0.091 * beat - 0.289 * evade, 0.342, fall), -0.224 * recoil],
    [
      0.056 * speed * (1 - fall) + 0.41 * stagger - 0.12 * alarm,
      0,
      evade * 1.37 + 0.122 * beat + 0.46 * Math.sin(fall * Math.PI),
    ],
  );
  const tip = child(rig, [0, -0.085, 0.197 + 0.075 * alarm - 0.068 * recoil]);
  const vanes = [],
    outer = [];
  const spread = 0.17 + alarm * 0.25 - evade * 0.26 + 0.106 * fall;
  for (const s of sides) {
    const shoulder = child(
      rig,
      [0.147 * s, 0.059, -0.007],
      [0, -s * 0.018, s * (spread + 0.19 * beat)],
      [s, 1, 1],
    );
    vanes.push(shoulder);
    outer.push(
      child(
        shoulder,
        [0.437, 0.127, -0.094],
        [0.085, -0.32 - 0.84 * evade, -0.23 + 0.31 * beat + evade * 0.66],
      ),
    );
  }
  const pivot = transformPoint(rig, zero);
  const sockets = {
    core: pivot,
    head: transformPoint(rig, [0, 0.081, 0.26]),
    tip: transformPoint(tip, [0, 0, 0.325]),
    origin: transformPoint(tip, [0, 0, 0.303]),
    left: transformPoint(outer[0], [0.544, 0, 0]),
    right: transformPoint(outer[1], [0.544, 0, 0]),
  };
  return {
    sockets,
    bones: {
      rig: [rig],
      cannon: [tip],
      vanes,
      outer,
      iris: [child(rig, [0, 0.036, 0.042], [0, 0, time * 1.73])],
    } as Bones,
  };
}

export function foePose(slot: number, input: FoeInput) {
  const spec = foeSpecs[slot];
  if (!spec) throw RangeError("Unknown enemy slot");
  const move = state(input);
  const { bones, sockets } =
    spec.kind === "wing" ? airborne(move, slot) : grounded(move, spec.kind === "warden");
  const root = transform(input.position, [0, input.yaw, 0], spec.kind === "warden" ? 3.1 : 1);
  for (const group of Object.values(bones)) {
    for (let i = 0; i < group.length; i++) group[i] = multiply(root, group[i]);
  }
  for (const key of ["head", "core", "origin", "tip", "left", "right"] as const)
    sockets[key] = transformPoint(root, sockets[key]);
  return { bones, sockets, move };
}

export function foeSockets(slot: number, input: FoeInput) {
  return foePose(slot, input).sockets;
}
