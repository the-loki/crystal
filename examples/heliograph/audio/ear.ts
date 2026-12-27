import type { Vec3 } from "@crystal/geometry";
import { viewpoint } from "../camera.ts";
import type { Flight } from "../flight/state.ts";
import type { Mission } from "../survey/state.ts";
import { shotAt } from "../tour/views.ts";

const still: Vec3 = [0, 0, 0];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function difference(a: Vec3, b: Vec3, dt = 1): Vec3 {
  return [(a[0] - b[0]) / dt, (a[1] - b[1]) / dt, (a[2] - b[2]) / dt];
}
function unit(v: Vec3): Vec3 {
  const m = Math.hypot(...v);
  return [v[0] / m, v[1] / m, v[2] / m];
}
function lateral([x, y, z]: Vec3, [u, v, w]: Vec3) {
  return unit([y * w - z * v, z * u - x * w, x * v - y * u]);
}

export function ear(s: Mission, f: Flight, position: Vec3, tick: number, dt: number, hour: number) {
  const time = tick * dt;
  const t = s.tour;
  const tour = t && shotAt(t.id, t.frame, time, 16 / 9);
  const shot = tour ?? viewpoint(s, f, position, 16 / 9, undefined, tick);
  const forward = unit(difference(shot.target, shot.position));
  const right = lateral(forward, shot.up);
  let velocity = f.velocity;
  let hush = s.phase === "totality" ? Math.max(0, 1 - Math.abs(s.age / 420 - 1) ** 3) : 0;
  if (t && tour) {
    // Differentiate the same camera path on both sides of a cut. A held
    // tracking shot still inherits the subject's motion as world time advances.
    const offset = t.playing && t.frame === 0 ? 1 : -1;
    const frame = t.playing ? t.frame + offset : t.frame;
    const other = shotAt(t.id, frame, time + offset * dt, 16 / 9);
    velocity = difference(other.position, tour.position, offset * dt);
    if (t.lighting) {
      hour = tour.hour;
      if (tour.transit !== undefined) hush = 1 - Math.abs(2 * tour.transit - 1);
    }
  }
  return {
    position: tour?.position ?? position,
    forward,
    up: shot.up,
    right,
    velocity,
    hour,
    hush,
    time,
  };
}
export type Ear = ReturnType<typeof ear>;

// A finite source width softens the side change when the pilot crosses
// a spray plume. Compress radial speed before a fast fly-by approaches Mach 1.
export function project(e: Ear, position: Vec3, reach: number, velocity: Vec3 = still) {
  const delta = difference(position, e.position);
  const width = Math.min(48, reach * 0.09);
  const squared = dot(delta, delta);
  const distance = Math.sqrt(squared + width * width);
  const approaching = (dot(e.velocity, delta) - dot(velocity, delta)) / distance;
  const q = squared / (reach * reach);
  const gain = Math.max(0, 1 - q) ** 2 / Math.sqrt(1 + 12 * q);
  return {
    gain: gain * (1 + 0.18 * Math.min(0, dot(e.forward, delta) / distance)),
    pan: (0.94 * dot(e.right, delta)) / distance,
    shift: 1 + 0.18 * Math.tanh(approaching / 62),
  };
}
