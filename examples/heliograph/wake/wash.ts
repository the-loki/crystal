import { randomStream } from "@crystal/core";
import type { ParticlePool } from "@crystal/effects";
import type { Vec3 } from "@crystal/geometry";
import { portSite } from "../port/site.ts";
import {
  type Counts,
  cross,
  delta,
  type Ground,
  kind,
  plus,
  ramp,
  type Sheet,
  scale,
  unit,
} from "./sheet.ts";
import type { Sample } from "./track.ts";

// One airborne mote per tick lives for up to 1.2 s. Surface packets last longer
// but arrive at one third the rate. Even overlapping land and lake stays bounded.
export const maxParticles = 150;
export const residence = 2.25;
const up: Vec3 = [0, 1, 0];

export function paved(x: number, y: number, z: number) {
  if (y < portSite[1] - 80) return false;
  const dx = Math.abs(portSite[0] - x),
    dz = portSite[2] - z;
  return (dx < 74 && Math.abs(dz) < 81) || (dx < 12 && dz > 0 && dz < 187);
}

function pressure(ground: number, s: Sample) {
  const clearance = s.position[1] - Math.max(0, ground);
  const [dx, dy, dz] = s.velocity;
  const motion = ramp(4, 32, Math.hypot(dx, dz));
  const lift = Math.max(motion, ramp(1.91, 3.48, clearance), ramp(0.06, 3, Math.abs(dy)));
  return s.drive * (1 - ramp(3, 17, clearance)) * lift;
}

function wet(height: number, level: number) {
  return height < 0 || (level > 0 && height <= level);
}

export function wash(pool: ParticlePool, { heightAt, levelAt }: Ground, s: Sample, tick: number) {
  const [x, y, z] = s.position;
  if (paved(x, y, z)) return;
  const ground = heightAt(x, z);
  const strength = pressure(ground, s);
  if (strength < 0.01) return;
  const [dx, , dz] = s.velocity;
  const speed = Math.hypot(dx, dz);
  const moving = ramp(8, 48, speed);
  const level = levelAt(x, z);
  const water = wet(ground, level);
  if (water && moving > 0 && tick % 3 === 0) {
    pool.emit(
      {
        origin: [x, level + 0.058, z],
        velocity: [0.54, 0, -0.19],
        color: [kind.ripple, Math.atan2(dx, -dz), speed],
        opacity: strength * moving,
        size: 5,
        endSize: 19,
        life: residence,
      },
      1,
    );
  }
  const interval = speed < 14 ? 6 : speed < 58 ? 3 : speed < 110 ? 2 : 1;
  if (tick % interval) return;
  const random = randomStream(Math.imul(tick, 0x9e3779b1) >>> 0);
  const side = (tick / interval) % 2 === 0 ? 1 : -1;
  const angle = Math.atan2(dx, -dz) + (random() - 0.5) * (6.28 - 5.8 * moving);
  const radial: Vec3 = [Math.cos(angle) * side, 0, Math.sin(angle) * side];
  const [ox, , oz] = plus(s.position, radial, 1.8 + random() * 1.94);
  const top = heightAt(ox, oz);
  if (wet(top, levelAt(ox, oz)) !== water || top >= y) return;
  const height = Math.max(0, top) + 0.42 + random() * 0.67;
  const rise = water ? 2.1 + random() * 4.2 : 1.4 + random() * 2.2;
  const push = 4 + random() * 3 + moving * 10;
  const drift = 0.016 + 0.043 * random();
  const size = 0.76 + 0.86 * random() + 0.002 * speed;
  const life = water ? 0.56 + random() * 0.31 : 0.94 + random() * 0.26;
  pool.emit(
    {
      origin: [ox, height, oz],
      velocity: [push * radial[0] + dx * drift, rise, push * radial[2] + dz * drift],
      gravity: water ? [0, -13, 0] : [1.8, -3.8, -0.62],
      color: [water ? kind.spray : kind.dust, Math.atan2(dx, -dz), speed],
      opacity: Math.min(1, strength * (1.5 - 0.5 * moving)),
      size,
      endSize: size * (2.15 + 0.6 * moving),
      life,
    },
    1,
  );
}
interface Mote {
  p: Vec3;
  kind: number;
  seed: number;
  age: number;
  size: number;
  weight: number;
  speed: number;
  heading: number;
  d: number;
}
function draw(sheet: Sheet, eye: Vec3, m: Mote) {
  const { p, size, weight, seed, age, speed, heading } = m;
  const view = unit(delta(eye, p));
  const right = unit(cross(up, view), [1, 0, 0]);
  const vertical = cross(view, right);
  if (speed < 14) {
    sheet.card(
      p,
      scale(right, size * 1.61),
      scale(vertical, size * 0.69),
      weight,
      m.kind,
      seed,
      age,
    );
    return;
  }
  // Project the wake along the flight path. Overhead views reveal long,
  // narrow streaks while a chase camera sees an end-on veil.
  const across = cross(view, [Math.sin(heading), 0, -Math.cos(heading)]);
  const span = unit(across, right);
  const visible = Math.hypot(...across);
  const length = size + speed * 0.039 * visible;
  const width = size * (m.kind === kind.spray ? 0.73 : 0.96);
  const brightness = weight * (1 - 0.58 * visible);
  sheet.card(
    p,
    scale(cross(span, view), length),
    scale(span, width),
    brightness,
    m.kind,
    seed,
    age,
  );
}

function swash(
  sheet: Sheet,
  now: Sample,
  { heightAt, levelAt }: Ground,
  state: Counts,
  eye: Vec3,
  fans: Float32Array[],
) {
  const [x, , z] = now.position;
  const ground = heightAt(x, z);
  if (paved(...now.position)) return;
  const slow = 1 - ramp(8, 48, Math.hypot(...now.velocity));
  const weight = pressure(ground, now) * slow;
  if (weight < 0.006) return;
  const level = levelAt(x, z);
  if (!wet(ground, level)) {
    for (const [side, fan] of fans.entries()) {
      const floor = heightAt(fan[12], fan[14]);
      if (wet(floor, levelAt(fan[12], fan[14]))) continue;
      const at: Vec3 = [fan[12], floor + 0.64, fan[14]];
      const axis = unit(cross(up, delta(eye, at)), [1, 0, 0]);
      sheet.card(at, scale(axis, 4.75), [0, 1.16, 0], weight, kind.rotor, side);
      state.dust++;
    }
    return;
  }
  state.ripples++;
  const [a, b] = fans;
  const span = scale(unit([a[12] - b[12], 0, a[14] - b[14]], [1, 0, 0]), 9.6);
  sheet.card([x, level + 0.058, z], span, [-span[2], 0, span[0]], weight, kind.ripple);
}

export function downwash(
  sheet: Sheet,
  pool: ParticlePool,
  eye: Vec3,
  partial: number,
  state: Counts,
  now: Sample,
  ground: Ground,
  fans: Float32Array[],
) {
  const clouds: Mote[] = [];
  swash(sheet, now, ground, state, eye, fans);
  pool.each((p) => {
    const age = (p.age + partial) / p.life;
    if (age >= 1) return;
    const center: Vec3 = [p.x + p.vx * partial, p.y + p.vy * partial, p.z + p.vz * partial];
    const [type, heading, speed] = p.color;
    const d = Math.hypot(...delta(eye, center));
    const size = p.startSize + (p.endSize - p.startSize) * age;
    let weight = p.opacity * ramp(0, 0.08, age) * (1 - ramp(0.28, 1, age));
    if (type === kind.spray)
      weight *= ramp(-0.4, 0.64, center[1] - ground.levelAt(center[0], center[2]));
    if (type !== kind.ripple) weight *= ramp(size * 0.92, size * 2.32, d);
    if (weight < 0.003) return;
    if (type === kind.ripple) {
      const a = Math.cos(heading),
        b = Math.sin(heading);
      const length = Math.max(3, speed * 0.057);
      sheet.card(
        center,
        [size * a, 0, size * b],
        [-length * b, 0, length * a],
        weight,
        kind.ripple,
        1,
        age,
      );
      state.ripples++;
    } else {
      if (type === kind.dust) state.dust++;
      else state.spray++;
      clouds.push({
        p: center,
        kind: type,
        seed: p.startSize,
        age,
        size,
        weight,
        d,
        speed,
        heading,
      });
    }
  });
  clouds.sort((a, b) => b.d - a.d);
  for (const mote of clouds) draw(sheet, eye, mote);
}
