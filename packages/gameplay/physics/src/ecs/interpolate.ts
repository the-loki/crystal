import { component, type Entity, type Nullable, type Optional, type World } from "@crystal/core";
import type { Quat, Vec3 } from "../types.ts";
import type { VehicleState, WheelState } from "../vehicle/config.ts";

export interface Pose {
  position: Vec3;
  rotation: Quat;
}
export const pose = component<Pose>("physics.pose");
export const previousPose = component<Pose>("physics.previous");

export const vehicleState = component<VehicleState>("physics.vehicle");
type WheelHistory = { wheels: readonly WheelState[]; dt: number };
export const previousWheels = component<Nullable<WheelHistory>>("physics.previousWheels");

function validate(alpha: number) {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1)
    throw RangeError("Expected an interpolation fraction from 0 to 1");
}

function position(a: Vec3, b: Vec3, t: number): Vec3 {
  const s = 1 - t;
  return [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t];
}

// Rotate around the axle in wheel space, after steering.
function spin([x, y, z, w]: Quat, angle: number): Quat {
  const s = Math.sin(angle / 2),
    c = Math.cos(angle / 2);
  return [x * c + w * s, y * c + z * s, z * c - y * s, w * c - x * s];
}

function wheel(a: WheelState, b: WheelState, alpha: number, dt: number): Pose {
  const tau = 2 * Math.PI;
  const delta = b.spin - a.spin;
  // The old angular velocity disambiguates whole turns. Keep the measured end angles.
  const turn = delta + tau * Math.round((a.angularVelocity * dt - delta) / tau);
  const axle = slerp(a.rotation, spin(b.rotation, -turn), alpha);
  return {
    position: position(a.position, b.position, alpha),
    rotation: spin(axle, turn * alpha),
  };
}

export function interpolateWheels(
  world: World,
  id: Entity,
  alpha: number,
): Optional<readonly Pose[]> {
  validate(alpha);
  const current = world.get(id, vehicleState)?.wheels;
  if (!current || alpha === 1) return current;
  const previous = world.get(id, previousWheels);
  if (!previous || previous.wheels.length !== current.length) return current;
  if (alpha === 0) return previous.wheels;
  return current.map((b, i) => wheel(previous.wheels[i], b, alpha, previous.dt));
}

function slerp(a: Quat, b: Quat, t: number): Quat {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const angle = Math.acos(Math.min(1, Math.abs(dot)));
  const weight = (v: number) => (angle < 1e-4 ? v : Math.sin(v * angle) / Math.sin(angle));
  const l = weight(1 - t),
    r = weight(t) * (dot < 0 ? -1 : 1);
  const x = a[0] * l + b[0] * r,
    y = a[1] * l + b[1] * r,
    z = a[2] * l + b[2] * r,
    w = a[3] * l + b[3] * r;
  const d = Math.hypot(x, y, z, w);
  return [x / d, y / d, z / d, w / d];
}

export function interpolatePose(world: World, id: Entity, alpha: number): Pose {
  validate(alpha);
  const current = world.get(id, pose);
  if (!current) throw Error(`Missing pose for entity ${id}`);
  const previous = world.get(id, previousPose);
  if (!previous || alpha === 1) return { ...current };
  return {
    position: position(previous.position, current.position, alpha),
    rotation: slerp(previous.rotation, current.rotation, alpha),
  };
}
