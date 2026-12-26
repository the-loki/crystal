import type { Motion } from "./pose.ts";
import { burst, guard, heal, parry } from "./stance.ts";

type Strike = "attack1" | "attack2" | "attack3";
export type HeroAction =
  | "burst"
  | "heal"
  | "guard"
  | "parry"
  | "idle"
  | "walk"
  | "run"
  | "jump"
  | "land"
  | "dodge"
  | Strike
  | "hit"
  | "down"
  | "victory";
type Key = readonly [
  phase: number,
  hipDrop: number,
  pitch: number,
  twist: number,
  shoulder: number,
  turn: number,
  roll: number,
  elbow: number,
  bladeLift: number,
  heading: number,
  bank: number,
];
const rest: Key = [0, 0, 0.08, 0.21, 0.29, 0.08, -0.31, -0.77, -0.44, -1.97, 0.27];
const recovery: Key = [1, 0, 0.08, 0.21, 0.29, 0.08, -0.31, -0.77, -0.44, -1.97, 0.27];
const blows: Record<Strike, readonly Key[]> = {
  attack1: [
    rest,
    [0.26, 0.088, 0.17, -0.86, -0.83, -0.86, -0.62, -1.04, 0.39, -2.34, 0.55],
    [0.55, 0.119, 0.27, 0.32, -1.77, 0.32, -0.12, -0.21, -0.09, 0.07, 1.38],
    [0.79, 0.093, 0.18, 0.94, -1.28, 0.49, -0.14, -0.68, -0.25, 1.76, 1.57],
    [0.94, 0.028, 0.14, 0.63, -0.64, 0.55, -0.32, -1.21, -0.14, 1.24, 0.84],
    [1, 0.012, 0.07, 0.47, -0.55, 0.39, -0.19, -1.16, -0.27, 1.09, 0.62],
  ],
  attack2: [
    [0, 0.012, 0.07, 0.47, -0.55, 0.39, -0.19, -1.16, -0.27, 1.09, 0.62],
    [0.23, 0.105, 0.19, 1.03, -1.19, 0.38, -0.08, -0.84, -0.56, 1.56, 1.07],
    [0.55, 0.045, 0.1, 0.12, -1.78, 0.39, -0.16, -0.18, 0.21, 0.06, 1.43],
    [0.82, 0.025, -0.086, -0.65, -2.39, -0.66, -0.37, -0.76, 0.71, -1.47, 1.25],
    [1, 0, -0.03, -0.47, -2.41, -0.27, -0.25, -0.92, 1.09, -1.48, 0.89],
  ],
  attack3: [
    [0, 0, -0.03, -0.47, -2.41, -0.27, -0.25, -0.92, 1.09, -1.48, 0.89],
    [0.28, 0.022, -0.18, -0.44, -2.99, -0.28, -0.36, -0.62, 1.59, -0.45, 0.16],
    [0.55, 0.151, 0.43, 0.21, -2.03, 0.14, -0.13, -0.28, -0.12, 0.12, 0.11],
    [0.72, 0.302, 0.69, 0.31, -1.61, 0.17, -0.14, -0.42, -0.46, 0.13, 0.03],
    [0.87, 0.214, 0.46, 0.25, -1.22, 0.1, -0.37, -0.71, -0.37, -0.48, 0.24],
    recovery,
  ],
};

function ease(t: number) {
  return t * t * (3 - 2 * t);
}
function stroke(m: Motion, id: Strike, t: number) {
  if ((id === "attack1" && t === 0) || (id === "attack3" && t === 1)) return;
  const keys = blows[id];
  const i = keys.findIndex(([time]) => time >= t);
  const b = keys[Math.max(1, i)],
    a = keys[Math.max(0, i - 1)];
  const f = ease((t - a[0]) / (b[0] - a[0]));
  const at = (index: number) => (f === 1 ? b[index] : a[index] + (b[index] - a[index]) * f);
  const power = t === 1 ? 0 : Math.sin(Math.PI * t);
  m.height -= at(1);
  m.spine = [at(2), at(3), -0.037 - 0.072 * power * Math.cos(Math.PI * t)];
  m.head = [-0.68 * at(2), -0.83 * at(3), 0.026];
  m.rightArm = [at(4), at(5), at(6)];
  m.rightBend = at(7);
  m.blade = [at(8), at(9), at(10)];
  m.left.z += 0.16 * power;
  m.right.z -= 0.11 * power;
  m.left.x += 0.045 * power;
  m.offset = 0.12 * power;
  m.leftArm = [0.12 + power * (0.35 + at(3) * 0.58), -0.21, 0.287 + 0.6 * power];
  m.leftBend = -0.86 - 0.19 * power;
}

type Act = Exclude<HeroAction, "idle" | "run" | "walk">;
export function act(m: Motion, action: Act, t: number) {
  const force = Math.sin(Math.PI * t);
  switch (action) {
    case "burst":
      burst(m, t);
      break;
    case "heal":
      heal(m, t);
      break;
    case "guard":
      guard(m, t);
      break;
    case "parry":
      parry(m, t);
      break;
    case "attack1":
    case "attack2":
    case "attack3":
      stroke(m, action, t);
      break;
    case "jump":
      m.left.y = 0.28 * force;
      m.left.z += 0.17 * force;
      m.right.y = 0.17 * force;
      m.right.z -= 0.22 * force;
      m.right.pitch = 0.52 * force;
      m.spine = [0.17 + 0.24 * force, -0.31 * force, -0.08];
      m.head = [-0.26, 0, 0.06];
      m.leftArm = [-0.81, -0.21, 1.14];
      m.rightArm = [0.72, 0, -0.65];
      m.rightBend = -0.76;
      m.blade = [0.15, -2.44, 0.4];
      break;
    case "land":
      m.height -= 0.264 * force;
      m.spine = [0.55 * force, 0.23, -0.08];
      m.head = [-0.27 * force, -0.2, 0];
      m.leftArm = [-0.24, -0.16, 0.94 * force];
      m.leftBend = -0.25;
      m.rightArm = [0.55 * force, 0.14, -0.82 * force];
      m.blade = [-0.18, -1.45, 0.42];
      break;
    case "dodge":
      m.height -= 0.243 * force;
      m.spine = [0.22 + 0.64 * force, -0.32 * force, -0.27 * force];
      m.head = [-0.59 * force, 0.15, 0.17];
      m.leftArm = [-0.41, -0.06, 0.57];
      m.leftBend = -1.08;
      m.rightArm = [0.65, 0.14, -0.54];
      m.rightBend = -0.42;
      m.left.z = 0.41 - 0.84 * t;
      m.left.y = 0.088 * force;
      m.right.z = -m.left.z;
      m.right.y = 0.154 * force;
      m.blade = [-0.17, -2.59, 0.4];
      break;
    case "hit":
      m.height -= 0.062 * force;
      m.spine = [-0.36 * force, -0.42 * force, 0.23 * force];
      m.head = [-0.18 * force, 0.23 * force, 0.29 * force];
      m.rightArm = [0.21, 0.13, -0.24 - 0.75 * force];
      m.rightBend = -0.89;
      m.leftArm = [-0.92 * force, -0.32, 0.14];
      m.leftBend = -1.26 * force;
      m.blade = [-0.36, -1.54, 0.59];
      break;
    case "down": {
      const k = ease(Math.min(1, t * 1.25));
      m.height -= 0.746 * k;
      m.offset = -0.68 * k;
      m.spine = [-1.5 * k, 0.06 - 0.21 * k, 0.092 * k];
      m.head = [0.02 + 0.19 * k, 0.42 * k, 0.19 * k];
      m.leftArm = [-0.17, -0.22, 0.27 + 0.91 * k];
      m.leftBend = -0.25;
      m.rightArm = [0.09, -0.16, -0.21 - 1.26 * k];
      m.rightBend = -0.17;
      m.blade = [-0.41 + 0.42 * k, -1.88, 0.56];
      m.left.pitch = -1.07 * k;
      m.right.pitch = -1.12 * k;
      break;
    }
    case "victory": {
      const k = ease(Math.min(1, t * 1.52));
      m.spine = [-0.09 * k, 0.28 * k, -0.01];
      m.head = [-0.28 * k, -0.38 * k, 0];
      m.rightArm = [0.15 - 3.03 * k, -0.11, -0.27 + 0.439 * k];
      m.rightBend = -0.48 + 0.24 * k;
      m.blade = [-0.44 + 1.81 * k, -1.75 + 0.87 * k, 0.24 + 1.273 * k];
      break;
    }
  }
  return m;
}
