import { burst } from "@crystal/effects";
import {
  component,
  event,
  type Plugin,
  type Step,
  type StepEvents,
  type World,
} from "@crystal/engine";
import type { Vec3 } from "@crystal/geometry";
import { sites } from "./landmarks.ts";

export type Input =
  | { type: "focus"; site: number }
  | { type: "hold"; active: boolean }
  | { type: "orbit"; yaw: number; pitch: number; zoom: number }
  | { type: "lanterns"; strength: number }
  | { type: "occlusion"; enabled: boolean }
  | { type: "overview" | "reset" | "toggle" | "cancel" | "photo" };

const home = { eye: [9.47, 6.6, 25.82], look: [0.16, 5.28, -1.1] } as const;
function initial(occlusion: boolean) {
  return {
    occlusion,
    selected: -1,
    lit: [false, false, false],
    won: false,
    night: false,
    held: false,
    power: 0,
    target: 0.6,
    margin: 0.115,
    miss: 0,
    celebrate: 0,
    phase: 0,
    festival: 0,
    yaw: 0,
    pitch: 0,
    zoom: 1,
    photo: false,
    strength: 1,
    eye: home.eye as Vec3,
    look: home.look as Vec3,
  };
}
export type Progress = ReturnType<typeof initial>;
const journey = component<Progress>("garden.journey");
const kindled = event<{ site: number }>("garden.kindled");
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function mark(state: Progress, index: number) {
  state.selected = index;
  state.held = false;
  state.miss = 0;
  state.power = 0;
  state.phase = 0;
  state.celebrate = 0;
  state.target = [0.61, 0.45, 0.76][index] ?? 0.61;
  state.yaw = 0;
  state.pitch = 0;
  state.zoom = 1;
}
function release(s: Progress, events: StepEvents) {
  if (!s.held) return;
  s.held = false;
  const i = s.selected;
  if (i < 0 || s.lit[i]) return;
  if (Math.abs(s.power - s.target) > s.margin) {
    s.miss = 1.18;
    return;
  }
  s.lit[i] = true;
  s.celebrate = 1.04;
  events.emit(kindled, { site: i });
  if (s.lit.every(Boolean)) {
    s.won = true;
    s.night = true;
    s.festival = 0;
  }
}
function action(s: Progress, input: Input, events: StepEvents) {
  switch (input.type) {
    case "reset":
      Object.assign(s, initial(s.occlusion));
      break;
    case "overview":
      mark(s, -1);
      break;
    case "focus":
      if (sites[input.site]) mark(s, input.site);
      break;
    case "cancel":
      s.held = false;
      s.power = 0;
      break;
    case "toggle":
      s.night = !s.night;
      break;
    case "photo":
      s.photo = !s.photo;
      break;
    case "occlusion":
      s.occlusion = input.enabled;
      break;
    case "lanterns":
      s.strength = clamp(input.strength, 0, 3);
      break;
    case "orbit":
      s.yaw = clamp(s.yaw + input.yaw, -0.73, 0.807);
      s.pitch = clamp(s.pitch + input.pitch, -0.161, 0.718);
      s.zoom = clamp(s.zoom + input.zoom, 0.51, 1.36);
      break;
    case "hold": {
      if (s.selected < 0 || s.lit[s.selected]) return;
      if (!input.active) release(s, events);
      else if (!s.held) {
        s.held = true;
        s.power = 0;
        s.miss = 0;
        s.phase = 0;
      }
    }
  }
}

function move(state: Progress, seconds: number) {
  const anchor = sites[state.selected] ?? home;
  const [tx, ty, tz] = anchor.look;
  const x = anchor.eye[0] - tx,
    y = anchor.eye[1] - ty,
    z = anchor.eye[2] - tz;
  const horizontal = Math.hypot(x, z);
  const angle = Math.atan2(x, z) + state.yaw;
  const distance = horizontal * state.zoom;
  const next: Vec3 = [
    tx + Math.sin(angle) * distance,
    Math.max(1.22, ty + y * state.zoom + state.pitch * distance),
    tz + Math.cos(angle) * distance,
  ];
  const k = 1 - Math.exp(-5.61 * seconds);
  const lerp = (a: Vec3, b: Vec3): Vec3 => [
    a[0] + k * (b[0] - a[0]),
    a[1] + k * (b[1] - a[1]),
    a[2] + k * (b[2] - a[2]),
  ];
  state.eye = lerp(state.eye, next);
  state.look = lerp(state.look, anchor.look);
}
function update(s: Progress, { dt, inputs, events }: Step<Input>) {
  for (const input of inputs) action(s, input, events);
  if (s.held) {
    s.phase = (s.phase + dt) % 2;
    s.power = 1 - Math.abs(s.phase - 1);
  }
  s.miss = Math.max(0, s.miss - dt);
  if (s.celebrate > 0) {
    s.celebrate = Math.max(0, s.celebrate - dt);
    if (!s.celebrate) mark(s, -1);
  }
  move(s, dt);
}
function fireworks(s: Progress, { dt, events, random }: Step<Input>) {
  for (const { value } of events.read(kindled)) {
    const origin = sites[value.site].at;
    events.emit(burst, {
      origin,
      count: 155,
      color: [1, 0.465, 0.083],
      velocity: [0, 1.648, 0],
      spread: [2.54, 2.26, 2.2],
      gravity: [0, -1.605, 0],
      size: 13,
      endSize: 2,
      life: 1.996,
    });
  }
  if (!s.won) return;
  const previous = s.festival;
  s.festival += dt;
  if (Math.floor(s.festival * 1.35) === Math.floor(previous * 1.35)) return;
  const origin: Vec3 = [random() * 23.01 - 14, 8.79 + random() * 4.531, -11 - random() * 5];
  const tint: Vec3 = random() < 0.5 ? [1, 0.54, 0.118] : [0.913, 0.224, 0.181];
  events.emit(burst, {
    origin,
    count: 212,
    color: tint,
    spread: [3.58, 3.63, 3.1],
    gravity: [0, -2.651, 0],
    size: 11,
    endSize: 1.055,
    life: 1.545,
  });
}

export function pilgrimage(
  world: World,
  occlusion = false,
): Plugin<Input> & { status: () => Progress } {
  const owner = world.create();
  world.set(owner, journey, initial(occlusion));
  const status = () => world.singleton(journey);
  return {
    name: "pilgrimage",
    status,
    systems: [
      { phase: "update", run: (step) => update(status(), step) },
      { phase: "update", run: (step) => fireworks(status(), step) },
    ],
    dispose: () => {
      world.destroy(owner);
    },
  };
}
