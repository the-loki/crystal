import type { Vec3 } from "@crystal/physics";
import type { Flight, Pilot, Warp } from "../flight/index.ts";
import { wrap } from "../flight/state.ts";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import { aim, bearing, itinerary, previous } from "./route.ts";
import type { Mission } from "./state.ts";
import { contracts } from "./trials.ts";

export interface Safety {
  heightAt: HeightAt;
  colliders: readonly Collider[];
  canWarp(warp: Warp): boolean;
}

function clamp(n: number, max = 1) {
  return Math.min(max, Math.max(-max, n));
}

// Match descent to the swept distance. Braking accounts for both horizontal and vertical inertia.
function altitude(from: Vec3, to: Vec3, range: number, f: Flight, at: Vec3) {
  const span = Math.max(1, Math.hypot(to[0] - from[0], to[2] - from[2]));
  const fraction = Math.min(1, range / span);
  const reference = to[1] + (from[1] - to[1]) * fraction;
  const rate = ((to[1] - from[1]) * Math.min(range * 1.15, f.speed)) / span;
  const delta = reference - at[1];
  const target = rate + clamp(delta * 1.7, Math.sqrt(Math.abs(delta) * 99));
  const stop = (to[1] - at[1]) * 1.72;
  return range < 48 ? clamp(stop, Math.sqrt(Math.abs(to[1] - at[1]) * 72)) : clamp(target, 173);
}

function direct(
  f: Flight,
  p: Pilot,
  at: Vec3,
  from: Vec3,
  goal: Vec3,
  final: boolean,
  speed: number,
) {
  const horizontal = Math.hypot(goal[0] - at[0], goal[2] - at[2]);
  const error = wrap(bearing(at, goal) - f.heading);
  const stop = final && horizontal < 4.5;
  p.turn = stop ? 0 : clamp(error * 2.44 - f.bank * 0.26);
  const aligned = Math.cos(error);
  const brake = final && horizontal < Math.max(4.5, f.speed ** 2 / 228 + f.speed * 0.065);
  const limit = final ? Math.min(310, Math.sqrt(horizontal * 172), horizontal * 1.72) : 310;
  const target = aligned < 0.28 ? 0 : Math.min(limit, speed) * Math.min(1, (aligned - 0.28) * 2.04);
  p.hover = stop || brake || target < 1.7;
  p.throttle = p.hover ? 0 : Math.min(1, target / 200);
  p.boost = target > 248 && !p.hover;
  // The guidance system also predicts terrain and allows a climb to override the requested sink.
  const velocity = altitude(from, goal, horizontal, f, at);
  const lift = 36 + 0.18 * f.speed;
  p.lift = clamp(velocity / lift);
  p.pitch = clamp(Math.asin(clamp((velocity - p.lift * lift) / Math.max(1, f.speed))) / 0.91);
  p.assist = true;
}

export function steer(s: Mission, f: Flight, p: Pilot, at: Vec3) {
  const goal = aim(s.leg, s.node);
  const final = s.node >= itinerary[s.leg].path.length;
  const corridor = itinerary[s.leg].key === "gorge" && s.node >= 10;
  const speed = corridor ? (s.node >= 15 ? 63 : 131) : 310;
  direct(f, p, at, previous(s.leg, s.node), goal, final, speed);
}

export function cruiseLevels({ heightAt, colliders }: Safety, [x, y, z]: Vec3, [a, b, c]: Vec3) {
  const u = a - x,
    v = c - z;
  const length = Math.hypot(u, v);
  const along = 1 / Math.max(1, length ** 2);
  let launch = y + 68;
  let intercept = b;
  let level = Math.max(660, y, b + 375);
  // Include a turning margin for cross-track error and braking from a running start.
  for (const {
    center: [cx, cy, cz],
    size: [w, h, d],
  } of colliders) {
    const dx = cx - x,
      dz = cz - z;
    const t = Math.max(0, Math.min(1, (u * dx + v * dz) * along));
    const r = Math.hypot(w, d) / 2;
    const top = cy + h / 2;
    if (Math.hypot(dx, dz) < r + 570) launch = Math.max(launch, top + 39);
    if (Math.hypot(dx - u * t, dz - v * t) < r + 150) {
      level = Math.max(level, top + 105);
      intercept = Math.max(intercept, top + 26 - Math.max(0, (1 - t) * length - r - 120) * 0.215);
    }
  }
  const count = Math.ceil(length / 24);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const top = heightAt(x + t * u, z + t * v);
    if (i < 20) launch = Math.max(launch, top + 34);
    level = Math.max(level, top + 132);
    intercept = Math.max(intercept, top + 44 - (1 - t) * length * 0.215);
  }
  return {
    intercept,
    release: Math.min(5500, launch),
    cruise: Math.min(5610, Math.max(level, launch)),
  };
}
function circle(f: Flight, p: Pilot, [x, y, z]: Vec3) {
  const {
    position: [cx, , cz],
    approach: [, altitude],
  } = contracts[0];
  const dx = x - cx,
    dz = z - cz;
  const radial = Math.atan2(dx, -dz);
  const error = Math.atan((500 - Math.hypot(dx, dz)) / 122);
  const course = radial - Math.PI / 2 + error;
  const rate = (-f.speed * (1 + f.speed * 0.0051)) / 990;
  p.turn = clamp(wrap(course - f.heading) * 1.94 + rate);
  p.throttle = 0.68;
  p.hover = false;
  p.boost = false;
  p.pitch = 0;
  p.lift = clamp((altitude - y) / 29);
  p.assist = true;
}

export function approach(s: Mission, f: Flight, p: Pilot, at: Vec3) {
  const j = s.journal;
  const { approach: goal, heading } = contracts[j.selected];
  const [x, y, z] = goal;
  const d = Math.hypot(x - at[0], z - at[2]);
  if (s.scanning && j.selected === 0) return circle(f, p, at);
  const { cruise, release } = j;
  if (j.stage === "departure") {
    if (at[1] < release || f.speed > 2) {
      p.throttle = 0;
      p.turn = 0;
      p.boost = false;
      p.hover = true;
      p.lift = 1;
      p.pitch = 0;
      p.assist = true;
      return;
    }
    j.stage = "cruise";
    j.start = at;
  }
  if (j.stage === "cruise" && d < 6 && f.speed < 1.8) j.stage = "align";
  if (j.stage === "cruise") {
    const glide = (cruise - j.intercept) / 0.22;
    if (d > glide || (d < 1e-3 && glide <= 0)) direct(f, p, at, j.start, [x, cruise, z], true, 310);
    else {
      const scale = glide / Math.max(0.01, d);
      direct(
        f,
        p,
        at,
        [x + (at[0] - x) * scale, cruise, z + (at[2] - z) * scale],
        [x, j.intercept, z],
        true,
        310,
      );
    }
    return;
  }
  const delta = wrap(heading - f.heading);
  p.turn = clamp(delta * 4);
  p.boost = false;
  p.throttle = 0;
  p.hover = true;
  p.pitch = 0;
  p.assist = true;
  const dy = y - at[1];
  p.lift = clamp((Math.sign(dy) * Math.min(Math.sqrt(70 * Math.abs(dy)), Math.abs(dy) * 2)) / 36);
  if (Math.abs(dy) < 0.28 && Math.abs(delta) < 0.002 && Math.abs(f.climb) < 0.75) j.stage = "hold";
}

export function checkpoint({ heightAt, canWarp }: Safety, s: Mission) {
  const current = aim(s.leg, s.node);
  const point = previous(s.leg, s.node);
  const heading = bearing(point, current);
  for (const offset of [20, 60, 180, 420, 900]) {
    const position: Vec3 = [
      point[0],
      Math.max(point[1], heightAt(point[0], point[2])) + offset,
      point[2],
    ];
    const warp = { position, heading };
    if (canWarp(warp)) return warp;
  }
  throw Error("No clear recovery approach");
}
