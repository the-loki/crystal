import type { Vec3 } from "@crystal/geometry";
import { type Flight, wrap } from "./flight/state.ts";
import type { Landscape } from "./flight/terrain.ts";
import { bearing, itinerary } from "./survey/route.ts";
import type { Mission } from "./survey/state.ts";
import { contracts, selectedTrial } from "./survey/trials.ts";

interface Shot {
  position: Vec3;
  target: Vec3;
  fovY: number;
  up: Vec3;
  hide: boolean;
  transit?: number;
}
function clamp(n: number) {
  return Math.min(1, Math.max(n, 0));
}
function blend(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function ease(t: number) {
  const s = clamp(t);
  return s * s * (3 - 2 * s);
}
function move([x, y, z]: Vec3, yaw: number, pitch: number, r: number): Vec3 {
  const span = Math.cos(pitch) * r;
  return [x + Math.sin(yaw) * span, y + Math.sin(pitch) * r, z - Math.cos(yaw) * span];
}
interface Dolly {
  from: Vec3;
  to: Vec3;
  focus: Vec3;
  fov: number;
}
const tracks: Record<(typeof itinerary)[number]["key"], Dolly> = {
  lagoon: { from: [12, 4, 24], to: [23, 6, 22], focus: [-27, 12, -19], fov: 1.14 },
  erg: {
    from: [10.13, 3.954, -10.7],
    to: [-8.613, 7.253, -24.874],
    focus: [0.33, 5.253, -1.5],
    fov: 1.011,
  },
  ridge: { from: [-14, 0, -17], to: [-19, 4, -19], focus: [32, 15, 22], fov: 1.06 },
  gorge: { from: [11, -3, -17], to: [18, 4, -17], focus: [4, -10, 22], fov: 1.11 },
  quarry: { from: [-2, -6.2, 14], to: [2, -5.2, 17], focus: [18, 20, -44], fov: 1.19 },
  solar: { from: [11, 4, 29], to: [-1, 3, 40], focus: [10, 20, -44], fov: 1.21 },
};
function instrument(s: Mission, aspect: number): Shot {
  const {
    key,
    target: [x, y, z],
  } = itinerary[s.leg];
  const { from, to, focus, fov } = tracks[key];
  const t = clamp(s.age / 147);
  const amount = 0.4 * t + 0.6 * ease(t);
  const position: Vec3 = [
    x + blend(from[0], to[0], amount),
    y + blend(from[1], to[1], amount),
    z + blend(from[2], to[2], amount),
  ];
  const target: Vec3 = [x + focus[0], y + focus[1], z + focus[2]];
  return {
    position,
    target,
    up: [0, 1, 0],
    hide: false,
    fovY: 2 * Math.atan(Math.tan(fov * 0.5) * Math.max(1, 1.12 / aspect)),
  };
}
function eclipse(s: Mission, aspect: number): Shot {
  const t = s.phase === "report" ? 1 : clamp(s.age / 840);
  const a = 2 * t - 1;
  return {
    position: [1104 + a * 13, 356 + a * 4, -7950 - a * 20],
    target: [1200 + a * 13, 548 + a * 4, -8750 - a * 20],
    fovY: (0.606 - 0.088 * a) * Math.max(1, 1 / Math.sqrt(aspect)),
    up: [0, 1, 0],
    hide: false,
    transit: 0.5 + 0.5 * a ** 3,
  };
}
function frameSite(s: Mission, f: Flight, at: Vec3) {
  if (s.phase !== "roam" || s.camera !== 0) return;
  const framing = surveyLens(s, f, at);
  if (framing) return framing;
  for (const t of contracts) {
    if (t.id !== "leviathan" && t.id !== "beacon" && t.id !== "eastport") continue;
    const view = frameTarget(t, f, at);
    if (view) return view;
  }
}
function surveyLens(s: Mission, f: Flight, at: Vec3) {
  const task = selectedTrial(s.journal);
  if (task?.id !== "prism" && task?.id !== "convoy") return;
  const rail = task.id === "convoy";
  const subject = rail ? s.journal.subject : task.position;
  if (!subject) return;
  const d = Math.hypot(at[0] - task.approach[0], at[2] - task.approach[2]);
  const above = at[1] - task.approach[1];
  const weight =
    ease((135 - d) / 82) *
    ease((104 - above) / 83) *
    ease((above + (rail ? 105 : 210)) / 66) *
    ease((70 - f.speed) / 64);
  if (!weight) return;
  const r = Math.hypot(subject[0] - at[0], subject[2] - at[2]);
  const line = Math.atan2(subject[1] - at[1], r);
  const fov = rail ? 0.462 : 0.927;
  // Preserve the pilot's horizontal aim as the subject moves through the landscape.
  return {
    weight,
    yaw: 0,
    tilt: line - fov * (rail ? 0.32 : 0.35),
    lift: fov * (rail ? 0.196 : 0.18),
    radius: rail ? 43 : 26,
    fov,
  };
}
function frameTarget(t: (typeof contracts)[number], f: Flight, at: Vec3) {
  const ship = t.id === "leviathan",
    port = t.id === "eastport";
  const d = Math.hypot(t.position[0] - at[0], t.position[2] - at[2]);
  const radius = ship ? 500 : port ? 0 : 250;
  const error = Math.abs(d - radius);
  const reach = port ? 97 : 180;
  const height = Math.max(at[1] - t.approach[1], 0);
  let weight =
    ease((reach - error) / (0.87 * reach)) *
    ease((112 - height) / 102) *
    ease((at[1] - t.approach[1] + 111) / 58) *
    ease(((ship ? 234 : 109) - f.speed) / (ship ? 87 : 91));
  if (!weight) return;
  const yaw = port ? -0.63 : ship ? -Math.PI * 0.5 : wrap(bearing(at, t.position) - f.heading);
  weight *= ease((Math.PI - Math.abs(yaw)) / 0.8);
  return {
    weight,
    yaw,
    tilt: port ? -1.064 : ship ? -0.401 : -0.364,
    lift: port ? 0.038 : ship ? 0.215 : 0.206,
    radius: port ? 32.4 : ship ? 27.4 : 23.8,
    fov: port ? 1.142 : ship ? 1.032 : 1.125,
  };
}
function follow(
  s: Mission,
  f: Flight,
  at: Vec3,
  aspect: number,
  sight: Landscape["sight"],
  tick: number,
): Shot {
  const { bank, speed, heading } = f;
  const close = s.camera === 1;
  const onboard = s.camera === 2;
  const launch =
    s.phase === "dock"
      ? 0
      : s.phase === "flight" && s.leg === 0 && s.recoveries === 0 && s.camera === 0
        ? ease(s.elapsed / 165)
        : 1;
  const pan = Math.sin(tick / 290) * 0.053;
  const motion = ease(speed / 310),
    fast = onboard ? 0.28 : close ? 0.188 : 0.113;
  const site = frameSite(s, f, at);
  const strength = (site?.weight ?? 0) * (1 - ease(Math.hypot(s.look.pitch, s.look.yaw) / 1.96));
  const yaw =
    heading +
    s.look.yaw +
    blend(blend(-0.648 + pan, -bank * fast, launch), site?.yaw ?? 0, strength);
  const pitch =
    blend(
      -0.182,
      (onboard ? 1 : 0.86) * f.pitch - (onboard ? 0.04 : close ? 0.245 : 0.284),
      launch,
    ) + s.look.pitch;
  const elevation = Math.max(
    -1.402,
    Math.min(1.402, blend(pitch, (site?.tilt ?? 0) + s.look.pitch, strength)),
  );
  const narrow = clamp((1.68 - aspect) * 0.81);
  const cockpitFov = 1.178 + motion * 0.08;
  const fov = blend(
    0.63,
    onboard ? cockpitFov : close ? 0.884 + motion * 0.085 : 0.877 + motion * 0.165,
    launch,
  );
  const fovY = blend(fov, site?.fov ?? 1, strength) + 0.32 * narrow;
  const k = Math.max(1, ((1.38 / aspect) * Math.tan(fov * 0.5)) / Math.tan(fovY * 0.5));
  const orbit = ease(Math.hypot(s.look.yaw, s.look.pitch) * 1.66);
  const radius =
    blend(17.85, close ? 15.12 + motion * 0.82 : 17.2 + motion * 4.64, launch) *
    k *
    (1 + orbit * 0.122);
  const arm = blend(radius, (site?.radius ?? 20) * k, strength);
  const desired = move(at, yaw, elevation, -arm);
  const span = onboard ? 0 : sight(at, desired) * arm;
  const hide = span < 8.2;
  const position = move(at, yaw, elevation, hide ? 0 : -span);
  const offset = blend(-0.165 * clamp((aspect - 1.18) / 0.6), 0, launch);
  const lift = blend(0.032, hide ? 0 : close ? 0.069 : 0.113, launch) * (1 - 0.62 * orbit);
  const target = move(
    position,
    yaw + offset,
    elevation + blend(lift, site?.lift ?? 0, strength),
    50,
  );
  const roll = bank * (hide ? 0.595 : 0.207) * launch * (1 - 0.92 * strength);
  return {
    position,
    target,
    up: [Math.cos(yaw) * Math.sin(roll), Math.cos(roll), Math.sin(yaw) * Math.sin(roll)],
    fovY,
    hide,
  };
}

export function viewpoint(
  s: Mission,
  f: Flight,
  at: Vec3,
  aspect: number,
  sight: Landscape["sight"] = () => 1,
  tick = 0,
) {
  const shot =
    s.phase === "link"
      ? instrument(s, aspect)
      : s.phase === "totality" || s.phase === "report"
        ? eclipse(s, aspect)
        : follow(s, f, at, aspect, sight, tick);
  return { ...shot, aspect, near: 0.21, far: 85000 };
}
