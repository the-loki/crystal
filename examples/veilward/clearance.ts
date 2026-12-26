import type { Vec3 } from "@crystal/geometry";
import { clamp } from "./combat/path.ts";
import type { Encounter } from "./combat/world.ts";
import { type FoeInput, state } from "./foes/motion.ts";
import { foeSpecs } from "./foes/pose.ts";
import { ease } from "./seals/gold.ts";
import { courts } from "./temple/ground.ts";
import { gates } from "./temple/thresholds.ts";

// A conservative free strip inside the lamps and both sets of parapets.
// Their union also leaves room to turn where the bridge meets a circular court.
function clearance(x: number, z: number) {
  return Math.max(
    Math.min(5.51 - Math.abs(x), courts[1].z - z, z + 31.85),
    courts[0].r - 0.56 - Math.hypot(x, z - courts[0].z),
    courts[1].r - 0.56 - Math.hypot(x, z - courts[1].z),
  );
}

function seal(s: Encounter, now: number, z: number, dz: number) {
  if (dz <= 0) return 1;
  for (let i = 1; i <= 2; i++) {
    const distance = gates[i][0] - z;
    if (distance <= 0 || distance > dz + 0.56) continue;
    const cleared = i === 1 ? s.courtClear : s.spanClear;
    // Let the camera pull back over the seal as the bronze wings retract.
    const open = cleared < 0 ? 0 : ease(0.12, 0.86, (now - cleared) / 51);
    return Math.min(1, Math.max(0.46, distance - 0.56 + open * 6) / dz);
  }
  return 1;
}

// Pull in before the orbit passes through the chest. The wider outer band
// softens the approach to the pauldrons and wing tips during a turn.
function armor(x: number, z: number, dx: number, dz: number, length: number, boss?: FoeInput) {
  if (!boss || boss.visible === false) return 1;
  const vx = boss.position[0] - x,
    vz = boss.position[2] - z;
  const distance = Math.hypot(vx, vz);
  if (distance >= length + 2.38) return 1;
  const across = Math.abs(vx * dz - vz * dx) / length;
  const along = (vx * dx + vz * dz) / length;
  const crossed = ease(-1.5, 1.05, along) * ease(6.32, 3.86, across);
  return 1 - crossed * (1 - clamp((distance - 2.38) / length, 0.097, 1));
}

export type CameraFoes = Readonly<Partial<Record<number, FoeInput>>>;

function formation(x: number, z: number, dx: number, dz: number, length: number, foes: CameraFoes) {
  let limit = armor(x, z, dx, dz, length, foes[5]);
  for (let i = 0; i < 5; i++) {
    const foe = foes[i];
    if (!foe || foe.visible === false) continue;
    const vx = foe.position[0] - x,
      vz = foe.position[2] - z;
    const along = (vx * dx + vz * dz) / length;
    if (along <= -0.39) continue;
    const across = (vx * dz - vz * dx) / length;
    const wing = foeSpecs[i].kind === "wing";
    const radius = wing ? 1.21 : 0.827;
    // Distance to the segment includes the far cap when a guard is behind the lens.
    const lateral = Math.hypot(across, Math.max(0, along - length));
    const standing = foe.dead ? ease(0.91, 0.18, foe.phase ?? 0) : 1;
    const crossed = ease(-0.39, 0.75, along) * ease(radius + 2.28, radius, lateral) * standing;
    const room = clamp((along - radius - 0.41) / length, 0.127, 1);
    limit = Math.min(limit, 1 - crossed * (1 - room));
  }
  return limit;
}

export function armScale(s: Encounter, now: number, [x, , z]: Vec3, eye: Vec3, foes?: CameraFoes) {
  const dx = eye[0] - x,
    dz = eye[2] - z;
  const length = Math.hypot(dx, dz),
    limit = Math.min(seal(s, now, z, dz), foes ? formation(x, z, dx, dz, length, foes) : 1);
  let t = 0;
  // Advance by the free distance rather than testing only the lens. A bounded
  // march keeps grazing turns conservative and independent of frame rate.
  for (let i = 0; i < 12; i++) {
    const step = clearance(x + t * dx, z + t * dz);
    if (step < 0.0001) break;
    t += step / length;
    if (t >= limit) return limit;
  }
  return t;
}

function depth(eye: Vec3, target: Vec3, hero: Vec3) {
  const x = target[0] - eye[0],
    z = target[2] - eye[2];
  return (x * (hero[0] - eye[0]) + z * (hero[2] - eye[2])) / Math.hypot(x, z);
}

function tilt(eye: Vec3, target: Vec3) {
  return Math.atan2(eye[1] - target[1], Math.hypot(target[0] - eye[0], target[2] - eye[2]));
}

// Fit an angular span above and below the optical axis. The lower limit is
// tighter because the warden's health bar occupies the bottom of the screen.
function aperture(span: number, bottom: number) {
  const top = 0.964;
  const a = Math.sin(span),
    b = (top + bottom) * Math.cos(span);
  return (2 * a) / (b + Math.hypot(b, 2 * a * Math.sqrt(top * bottom)));
}

export function reframe(
  hero: Vec3,
  eye: Vec3,
  target: Vec3,
  fov: number,
  boss: number,
  t: number,
  warden?: FoeInput,
) {
  const [x, h, z] = hero;
  const y = t * eye[1] + (1 - t) * (3.04 + 1.22 * boss + 0.95 * h);
  const position: Vec3 = [x + t * (eye[0] - x), y, z + t * (eye[2] - z)];
  const distance = depth(position, target, hero);
  const floor = 0.35 * h;
  const feet = Math.atan2(y - floor, distance);
  const front = warden ? depth(position, target, warden.position) - distance : 2.39;
  const height = warden ? 6.64 + (warden.action === "storm" ? 1.98 * state(warden).lift : 0) : 8.62;
  const face = warden
    ? ease(0, 0.88, front / Math.max(1, Math.hypot(warden.position[0] - x, warden.position[2] - z)))
    : 1;
  const top = Math.min(
    Math.atan2(y - h - 2.31, distance),
    Math.atan2(y - 3.13 - boss * (height - 3.13) * face, distance + Math.max(2.39, front)),
  );
  const tan = Math.tan(fov / 2);
  const before = Math.atan2(eye[1] - floor, depth(eye, target, hero)) - tilt(eye, target);
  const blend = clamp((1 - t) * 2);
  // Clear the cloak and the indicator when the orbit is pushed toward the knight.
  const raised = (1 - boss * face) * ease(0.82, 0.39, t);
  const bottom =
    (Math.tan(before) / tan) * (1 - blend) + (0.66 - 0.036 * boss - 0.252 * raised) * blend;
  const half = Math.max(tan, aperture(feet - top, bottom));
  const pitch = feet - Math.atan(bottom * half);
  const along = Math.hypot(target[0] - position[0], target[2] - position[2]);
  const aim: Vec3 = [target[0], y - along * Math.tan(pitch), target[2]];
  return { position, aim, fov: 2 * Math.atan(half) };
}
