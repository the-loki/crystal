import type { Vec3 } from "@crystal/physics";
import type { Flight, Pilot, Warp } from "../flight/index.ts";
import { wrap } from "../flight/state.ts";
import type { HeightAt } from "../flight/terrain.ts";
import { aim, bearing, itinerary, previous } from "./route.ts";
import type { Mission } from "./state.ts";

export interface Safety {
  heightAt: HeightAt;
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

export function steer(s: Mission, f: Flight, p: Pilot, at: Vec3) {
  const goal = aim(s.leg, s.node);
  const final = s.node >= itinerary[s.leg].path.length;
  const horizontal = Math.hypot(goal[0] - at[0], goal[2] - at[2]);
  const error = wrap(bearing(at, goal) - f.heading);
  const from = previous(s.leg, s.node);
  const stop = final && horizontal < 4.5;
  p.turn = stop ? 0 : clamp(error * 2.44 - f.bank * 0.26);
  const aligned = Math.cos(error);
  const brake = final && horizontal < Math.max(4.5, f.speed ** 2 / 228 + f.speed * 0.065);
  const limit = final ? Math.min(310, Math.sqrt(horizontal * 172), horizontal * 1.72) : 310;
  const corridor = itinerary[s.leg].key === "gorge" && s.node >= 10;
  const speed = corridor ? (s.node >= 15 ? 63 : 131) : limit;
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
