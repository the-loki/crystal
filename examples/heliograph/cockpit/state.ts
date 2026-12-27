import { transform, type Vec3 } from "@crystal/geometry";
import { airframe } from "../flight/attitude.ts";
import { type Flight, wrap } from "../flight/state.ts";
import { bearing, distance } from "../survey/route.ts";

export interface Instruments {
  eye: Vec3;
  flight: Flight;
  target?: Vec3;
  scan: number;
  time: number;
  darkness: number;
}

// The instrument platform follows the damped onboard axis, independent of free look.
// The frame uses +X right, +Y up, −Z forward, opposite the exterior model's nose.
export function mount(eye: Vec3, { heading, bank, pitch }: Flight) {
  const gimbal = airframe(heading - 0.244 * bank, pitch - 0.04, 0.627 * bank);
  return transform(eye, gimbal, [-1, 1, -1]);
}

export function readout(eye: Vec3, f: Flight, target?: Vec3) {
  const range = target ? Math.round(distance(eye, target)) : -1;
  return {
    heading: (Math.round((wrap(f.heading) * 180) / Math.PI) + 360) % 360,
    speed: Math.max(0, Math.round(f.speed * 3.6)),
    agl: Math.max(0, Math.round(f.clearance)),
    course:
      target && Math.hypot(target[0] - eye[0], target[2] - eye[2]) >= 0.5
        ? wrap(bearing(eye, target) - f.heading)
        : 0,
    range,
    alert: f.crashed || (f.clearance < 15 && !f.grounded && f.speed > 25),
  };
}

function bounded(value: number) {
  return value >= 0 && value <= 1;
}

export function validate({ eye, flight: f, target, scan, time, darkness }: Instruments) {
  if (
    !eye.every(Number.isFinite) ||
    (target && !target.every(Number.isFinite)) ||
    ![f.heading, f.pitch, f.bank, f.speed, f.climb, f.clearance, time].every(Number.isFinite) ||
    ![scan, darkness, f.throttle, f.boost, f.hover, f.gear].every(bounded)
  ) {
    throw RangeError("Invalid cockpit telemetry");
  }
}
