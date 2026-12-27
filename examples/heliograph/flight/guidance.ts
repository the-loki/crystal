import type { Vec3 } from "@crystal/physics";
import { gearClearance } from "../craft/landing.ts";
import { dt } from "./attitude.ts";
import { type Flight, type Pilot, wrap } from "./state.ts";
import { ceiling, type HeightAt, type Landscape, limit } from "./terrain.ts";

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(n, max));
}
function approach(n: number, goal: number, rate: number) {
  return n + clamp(goal - n, -rate * dt, rate * dt);
}

function bank(s: Flight, input: Pilot, [x, , z]: Vec3) {
  const edge = Math.max(Math.abs(x), Math.abs(z));
  const range = 48 + s.speed * 2.4;
  let turn = input.turn;
  if (s.speed > 3 && edge > limit - range) {
    const error = wrap(Math.atan2(-x, z) - s.heading);
    const gain = clamp((edge - limit + range) / (0.26 * range), 0, 1);
    turn += gain * (clamp(error * 2, -1, 1) - turn);
  }
  const roll = clamp(s.speed / 84, 0, 1);
  s.bank += dt * 5.4 * (turn * roll * 1.02 - s.bank);
  const steer = turn * (1 - roll) + s.bank / 1.02;
  s.heading = wrap(s.heading + dt * steer * (1.98 / (1 + s.speed * 0.0051)));
}

const brakes = 115,
  liftResponse = 46;

// Integrate the same fixed-step ramp as the pilot controls, excluding contact corrections.
function coast(velocity: number, rate: number) {
  const ticks = Math.floor(Math.abs(velocity) / (rate * dt));
  return dt * ticks * (velocity - (Math.sign(velocity) * rate * dt * (ticks + 1)) / 2);
}
export function stoppingDistance(speed: number) {
  return coast(speed, brakes);
}
export function liftTravel(climb: number) {
  return coast(climb, liftResponse);
}
function engine(s: Flight, input: Pilot) {
  const thrust = input.hover ? 0 : input.throttle;
  const boosted = !input.hover && input.boost;
  s.throttle = approach(s.throttle, thrust, 2.2);
  s.boost = approach(s.boost, boosted ? 1 : 0, 3.5);
  s.hover = approach(s.hover, input.hover ? 1 : 0, 1.6);
  const goal = boosted ? 310 : thrust * 200;
  const rate = goal > s.speed ? (boosted ? 96 : 52) : input.hover ? brakes : 74;
  return approach(s.speed, goal, rate);
}

// Project the wing roots and tips along the current turn. Protect the swept
// corridor early enough to climb or trade forward speed for vertical lift.
function profile(h: HeightAt, [x, y, z]: Vec3, s: Flight, speed: number, margin: number) {
  let climb = -Infinity;
  const horizon = clamp(speed * 2.65, 20, 830);
  const spin = (s.bank * 1.94) / (1 + speed * 0.0051);
  const step = 8 / Math.max(8, speed);
  const angle = step * spin;
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  let u = Math.sin(s.heading),
    v = Math.cos(s.heading);
  for (let d = 0; d < horizon; d += 8) {
    const floor = Math.max(0, h(x, z), h(x + v * 6, z + u * 6), h(x - v * 6, z - u * 6));
    const dy = floor + margin - y;
    const lead = d / Math.max(8, speed);
    climb = Math.max(climb, dy / Math.max(0.27, lead + (dy < 0 ? 0.17 : -0.35)));
    x += 8 * u;
    z -= 8 * v;
    const a = u;
    u = u * cos + v * sin;
    v = v * cos - a * sin;
  }
  return climb;
}

function autopilot(s: Flight, land: Landscape, at: Vec3, speed: number, climb: number) {
  const margin = 3.2 + 0.018 * speed + Math.abs(Math.sin(s.bank)) * 5.65;
  const rise = profile(land.heightAt, at, s, speed, margin);
  const target = Math.max(rise, climb, (margin - s.clearance) * 3.2);
  const accelerated = approach(s.climb, Math.min(182, target), 108);
  const flightPath = rise > 153 ? Math.min(speed, Math.max(42, (speed * 150) / rise)) : speed;
  return { speed: Math.max(s.speed - 155 * dt, flightPath), climb: accelerated };
}

function settle(s: Flight, clearance: number, lift: number, solid: boolean) {
  const floor = solid ? gearClearance : 3.4;
  const dy = clearance - floor;
  if (dy < 0.012 && lift <= 0) return clamp(-dy / dt, -1, 9);
  const rate = lift * 36;
  const sink = -Math.min(2.64 * Math.max(0, dy), Math.sqrt(Math.max(0, dy) * 60));
  return Math.max(sink, approach(s.climb, rate, liftResponse));
}

function flightPath(s: Flight, input: Pilot, at: Vec3, land: Landscape) {
  let speed = engine(s, input);
  const [x, y, z] = at;
  const level = land.floor(at);
  const solid = land.solid(at, level);
  const low = speed < 4.6 && (input.hover || (!input.boost && input.throttle < 0.02));
  const target = Math.sin(input.pitch * 0.91) * speed + input.lift * (36 + 0.18 * speed);
  let climb = approach(s.climb, clamp(target, -188, 188), 72);
  if (low) climb = settle(s, y - level, input.lift, solid);
  else if (input.assist) ({ speed, climb } = autopilot(s, land, at, speed, climb));
  const maxClimb = clamp((ceiling - y) * 2, 0, 202);
  climb = Math.min(climb, maxClimb);
  speed = Math.min(speed, Math.sqrt(Math.max(0, 310 ** 2 - climb ** 2)));
  const dx = clamp(Math.sin(s.heading) * speed, -(x + limit) * 2, (limit - x) * 2);
  const dz = clamp(-Math.cos(s.heading) * speed, -(z + limit) * 2, (limit - z) * 2);
  return { velocity: [dx, climb, dz] as Vec3, speed, solid };
}

export function guide(s: Flight, input: Pilot, at: Vec3, land: Landscape): Vec3 {
  bank(s, input, at);
  const { velocity, speed, solid } = flightPath(s, input, at, land);
  const nose = Math.atan2(velocity[1], Math.max(speed, 38)) * clamp(speed / 32, 0, 1);
  s.pitch += dt * 5.8 * (clamp(nose, -0.91, 0.91) - s.pitch);
  const lower = solid && speed < 22 && s.clearance < 23;
  s.gear = approach(s.gear, lower ? 1 : 0, 1.76);
  return velocity;
}
