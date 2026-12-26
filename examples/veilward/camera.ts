import { camera, type Vec3 } from "@crystal/geometry";
import { finale, finishing } from "./cast.ts";
import { armScale, reframe } from "./clearance.ts";
import { clamp, deltaYaw } from "./combat/path.ts";
import type { Encounter } from "./combat/world.ts";
import type { FoeInput } from "./foes/index.ts";
import type { HeroInput } from "./hero/index.ts";
import { ease } from "./seals/gold.ts";
import { dialCenter } from "./temple/clock.ts";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function project(m: Float32Array, [x, y, z]: Vec3) {
  const row = (i: number) => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i];
  const w = row(3);
  if (w <= 0.05) return;
  return { x: 0.5 + (0.5 * row(0)) / w, y: 0.5 - (0.5 * row(1)) / w };
}

function lens(position: Vec3, target: Vec3, aspect: number, fovY: number) {
  const cam = camera({ position, target, aspect, fovY, near: 0.09, far: 740 });
  return { camera: cam, target };
}
function title(aspect: number, time: number) {
  const tall = clamp((1.27 - aspect) / 0.69);
  const arc = 0.112 * Math.sin(time * 0.42);
  return lens(
    [mix(0.24, -0.34, tall) + arc, 1.19 + 0.025 * Math.sin(time * 0.51), 15.1 - tall * 0.95],
    [mix(0, -0.44, tall), 1.39 + tall * 1.31, 22],
    aspect,
    0.812 + tall * 0.38,
  );
}
function victory(hero: HeroInput, aspect: number, age: number) {
  const [x, , z] = hero.position;
  const tall = aspect < 1.04;
  const focus = ease(0, 1.89, age);
  const angle = hero.yaw + 0.26 + 0.31 * focus + 0.045 * Math.sin(age * 0.89);
  const range = 4.313 + (tall ? 1.824 : 0.368) * (1 - focus);
  const eye: Vec3 = [x + Math.sin(angle) * range, 1.03, z + Math.cos(angle) * range];
  const fov = tall ? 1.313 : 0.879;
  const space = tall ? 0 : range * Math.tan(fov / 2) * Math.min(1.32, aspect * 0.456);
  const height = tall ? 2.193 : 1.585;
  return lens(eye, [x - Math.cos(angle) * space, height, z + Math.sin(angle) * space], aspect, fov);
}
function fallen(hero: HeroInput, aspect: number, age: number) {
  const [x, h, z] = hero.position;
  const tall = aspect < 1.04;
  const drop = ease(0.18, 0.857, age);
  const settle = ease(0.02, 2.33, age);
  const angle = hero.yaw - 0.48 - 0.44 * settle;
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  const range = 2.774 - 1.227 * settle;
  const rise = 2.38 + 0.86 * settle;
  const fov =
    2 * Math.atan(tall ? Math.max(0.62, 0.424 / aspect) : Math.max(0.432, 0.891 / aspect));
  const offset = tall
    ? 0
    : Math.hypot(range, rise) * Math.tan(fov * 0.5) * Math.min(1.14, aspect * 0.448);
  const back = 0.166 + 0.53 * drop;
  const centerX = x - 0.417 * Math.cos(hero.yaw) - back * Math.sin(hero.yaw) - offset * dz;
  const centerZ = z + 0.417 * Math.sin(hero.yaw) - back * Math.cos(hero.yaw) + offset * dx;
  const y = h + 0.857 - 0.56 * drop + (tall ? 0.593 : 0);
  const eye: Vec3 = [centerX + dx * range, y + rise, centerZ + dz * range];
  return lens(eye, [centerX, y, centerZ], aspect, fov);
}
export function frameCamera(
  s: Encounter,
  hero: HeroInput,
  aspect: number,
  t: number,
  warden?: FoeInput,
) {
  const now = s.tick + t - 1;
  if (s.phase === "title") return title(aspect, hero.time);
  if (s.phase === "down") return fallen(hero, aspect, Math.max(0, (now - s.ended) / 60));
  if (s.phase === "victory" && !finishing(s))
    return victory(hero, aspect, Math.max(0, (now - s.ended - finale) / 60));
  const [x, h, z] = hero.position;
  let yaw = s.previousYaw + deltaYaw(s.previousYaw, s.yaw) * t;
  const restore = s.phase === "victory" ? ease(3, finale, now - s.ended) : 0;
  if (restore) {
    const turn = deltaYaw(yaw, Math.atan2(dialCenter[0] - x, dialCenter[2] - z));
    yaw += turn * ease(1.14, 0.397, Math.abs(turn)) * 0.614 * restore;
  }
  const pitch = mix(s.previousPitch, s.pitch, t) * (1 - restore);
  const boss = s.stage === "warden" ? ease(0, 82, now - s.entered) : 0;
  const tall = clamp((1.32 - aspect) / 0.69);
  const pulse = hero.action === "burst" ? Math.sin((hero.phase ?? 0) * Math.PI) : 0;
  // A wider shoulder angle separates the two helmets as the guards close in.
  const court =
    s.stage === "court"
      ? ease(0, 50, now - s.entered)
      : s.courtClear > 0
        ? ease(53, 0, now - s.courtClear)
        : 0;
  const duel = court * (1 - tall);
  // Return before impact so a successful parry can cancel the swing without a cut.
  const strike = warden?.action === "slam" ? (warden.phase ?? 0) : 0;
  const lift = boss * ease(0.02, 0.27, strike) * ease(0.62, 0.48, strike);
  const away =
    4.31 + 2.91 * boss + 0.72 * tall + 0.68 * pulse - 0.94 * duel + 1.02 * lift - 2.21 * restore;
  const offset = -0.74 - (0.4 + 1.38 * duel + 2.16 * boss - 0.79 * restore) * (1 - tall);
  const focus = 5.13 - 2.52 * duel - 2.18 * boss;
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  const climb = Math.sin(pitch) * away;
  const eye: Vec3 = [
    x - dx * away + dz * offset,
    Math.max(
      0.87,
      2.491 + 1.42 * boss + 0.48 * lift + 0.38 * h + 0.32 * pulse + climb - 1.96 * restore,
    ),
    z - dz * away - dx * offset,
  ];
  const target: Vec3 = [
    x + dx * focus,
    0.648 +
      0.474 * duel +
      2.18 * boss +
      1.111 * lift +
      0.35 * h -
      0.18 * climb -
      0.168 * restore -
      1.9 * Math.max(0, pitch - 0.4),
    z + dz * focus,
  ];
  const fov = 0.925 + 0.166 * boss + 0.094 * lift + 0.36 * tall + 0.047 * pulse - 0.061 * restore;
  const reach = armScale(s, now, hero.position, eye, warden);
  if (reach >= 1) return lens(eye, target, aspect, fov);
  const shot = reframe(hero.position, eye, target, fov, boss, reach, warden);
  return lens(shot.position, shot.aim, aspect, shot.fov);
}
