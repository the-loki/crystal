import type { Vec3 } from "@crystal/geometry";

export type FoeAction =
  | "idle"
  | "walk"
  | "strike"
  | "shoot"
  | "evade"
  | "sweep"
  | "slam"
  | "storm"
  | "awaken"
  | "hit"
  | "down";

export interface FoeInput {
  position: Vec3;
  yaw: number;
  time: number;
  speed?: number;
  distance?: number;
  action?: FoeAction;
  phase?: number;
  weight?: number;
  dead?: boolean;
  stage?: 1 | 2;
  visible?: boolean;
  hit?: number;
}

export function clamp(t: number) {
  return Math.min(1, Math.max(0, t));
}
export function smooth(a: number, b: number, t: number) {
  const s = clamp((t - a) / (b - a));
  return s * s * (3 - 2 * s);
}
export function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

type Stroke = readonly [
  t: number,
  r: number,
  y: number,
  angle: number,
  elevation: number,
  edge: number,
  roll: number,
  yaw: number,
  crouch: number,
];
const guard: Stroke = [0, 0.64, 1.07, -1.19, -0.48, 0.82, 0.39, 0.24, 0];
const warden: Stroke = [0, 0.697, 0.89, -1.24, -0.51, -0.65, -0.91, 0.13, 0];
const attack: Record<"strike" | "sweep" | "slam", readonly Stroke[]> = {
  strike: [
    guard,
    [0.31, 0.74, 1.03, -1.63, 0.51, -0.84, 0.92, -0.54, 0.094],
    [0.46, 0.81, 1.42, -0.98, 0.31, -0.68, 1.13, -0.18, 0.042],
    [0.56, 0.97, 0.96, 0, -0.12, 0, 1.4, 0.45, 0.156],
    [0.67, 0.82, 0.79, 0.69, -0.37, 1.14, 1.11, 0.86, 0.203],
    [1, 0.64, 1.07, -1.19, -0.48, 0.82, 0.39, 0.24, 0],
  ],
  sweep: [
    warden,
    [0.24, 0.8, 1.13, -1.93, 0.34, -1.89, 1.1, -0.97, 0.097],
    [0.4, 0.81, 0.83, -1.64, 0.03, -1.81, 1.45, -0.88, 0.134],
    [0.59, 0.763, 0.656, 0, -0.24, 0, 1.57, 0.51, 0.158],
    [0.78, 0.839, 0.694, 1.48, -0.29, 1.84, 1.57, 1.47, 0.14],
    [0.86, 0.763, 0.839, 1.2, -0.41, 1.7, 1.32, 1.16, 0.13],
    [1, 0.697, 0.89, -1.24, -0.51, -0.65, -0.91, 0.13, 0],
  ],
  slam: [
    warden,
    [0.3, 0.458, 1.94, -0.77, 1.34, -0.39, 0.06, -0.12, 0],
    [0.415, 0.403, 2.001, -0.63, 1.69, -0.13, 0.1, 0.038, -0.014],
    [0.51, 0.676, 1.874, -0.29, 0.47, -0.05, 0.04, 0.12, 0.012],
    [0.62, 0.543, 0.942, 0, -1.225, 0, 0.12, 0.44, 0.308],
    [0.78, 0.554, 0.937, -0.032, -1.211, 0.024, 0.14, 0.37, 0.294],
    [1, 0.697, 0.89, -1.24, -0.51, -0.65, -0.91, 0.13, 0],
  ],
};

const peaks: Partial<Record<FoeAction, number>> = {
  strike: 0.56,
  slam: 0.62,
  storm: 0.65,
  shoot: 0.6,
  sweep: 0.59,
  awaken: 0.7,
};
export function state(input: FoeInput) {
  const { time, dead = false, action: requested = "idle", weight = 1 } = input;
  const action = dead ? "down" : requested;
  const phase = clamp(input.phase ?? (dead ? 1 : 0));
  const w = clamp(weight);
  const speed = input.speed ?? (action === "walk" ? 1.6 : 0);
  const distance = input.distance ?? time * speed;
  const force = Math.sin(Math.PI * phase) * w;
  const fall = action === "down" ? w * smooth(0, 0.84, phase) : 0;
  const stagger = action === "hit" ? force : 0;
  const hit = clamp(input.hit ?? stagger);
  const lift =
    action === "storm" ? w * smooth(0.09, 0.55, phase) * (1 - smooth(0.72, 1, phase)) : 0;
  const open = action === "awaken" ? smooth(0.14, 0.81, phase) * w : input.stage === 2 ? 1 : 0;
  const evade = action === "evade" ? force : 0;
  const shot = action === "shoot" ? w : 0;
  const peak = peaks[action];
  const alarm = peak
    ? w * smooth(0, peak * 0.84, phase) * (1 - smooth(peak, peak + 0.21, phase))
    : 0;
  return {
    time,
    action,
    phase,
    w,
    speed,
    distance,
    fall,
    stagger,
    hit,
    lift,
    open,
    evade,
    shot,
    alarm,
  };
}
export type State = ReturnType<typeof state>;

// A monotone Hermite curve keeps a moving blade fast through contact without overshooting a stop.
function slope(frames: readonly Stroke[], i: number, id: number) {
  if (!i || i + 1 >= frames.length) return 0;
  const a = frames[i - 1],
    b = frames[i],
    c = frames[i + 1];
  const left = (b[id] - a[id]) / (b[0] - a[0]),
    right = (c[id] - b[id]) / (c[0] - b[0]);
  return left * right > 0 ? (2 * left * right) / (left + right) : 0;
}

export function swing({ action, phase, w, fall, stagger, lift }: State, boss: boolean) {
  const base = boss ? warden : guard;
  const frames =
    action === "strike" || action === "sweep" || action === "slam" ? attack[action] : [base];
  const i = Math.max(
    0,
    frames.findIndex(([p]) => p >= phase),
  );
  const a = frames[Math.max(0, i - 1)],
    b = frames[i];
  const duration = b[0] - a[0];
  const t = i ? (phase - a[0]) / duration : 0;
  const eased = smooth(0, 1, t);
  const at = (id: number) => {
    if (!i) return base[id];
    const tangent = (1 - t) * slope(frames, i - 1, id) - t * slope(frames, i, id);
    return mix(base[id], mix(a[id], b[id], eased) + duration * t * (1 - t) * tangent, w);
  };
  const y = mix(at(2) + 0.16 * stagger + 0.17 * lift, boss ? 0.16 : 0.122, fall);
  const yaw = at(7) + 0.13 * stagger - 0.17 * lift;
  const angle = at(3) - stagger * 0.37;
  const radius = at(1) + fall * 0.24;
  const hand: Vec3 = [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
  const pitch = mix(at(4) + 0.08 * stagger, 0.028, fall);
  const edge = mix(at(5), -1.09, fall);
  const roll = mix(at(6), 0, fall);
  const drop = at(8) + 0.04 * stagger;
  return { hand, pitch, edge, roll, yaw, drop };
}
