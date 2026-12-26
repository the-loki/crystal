import { transform, transformPoint, type Vec3 } from "@crystal/geometry";
import { pose, previousPose, vehicleState } from "@crystal/physics";
import { clamp } from "../driving.ts";
import { type RaceStep, race, racer } from "../field.ts";
import { distanceToRoad, road, station } from "../road.ts";
import type { Layers } from "./layers.ts";

function imprint(q: Vec3, hint: number): Vec3 {
  const d = station(q, hint);
  const { y, bank } = road(d);
  return [q[0], y + bank * distanceToRoad(q, d) + 0.009, q[2]];
}

export function skid(step: RaceStep, fx: Layers, random: () => number) {
  const { world } = step;
  const session = world.singleton(race);
  const id = session.cars[0],
    r = world.require(id, racer);
  if (r.done || r.immobile > 2 || r.speed < 3.8) return;
  const telemetry = world.require(id, vehicleState);
  const braking = session.control.handbrake ? 1 : clamp((r.brake - 0.64) * 2.51, 0);
  for (const wheel of telemetry.wheels.slice(2)) {
    if (!wheel.contact) continue;
    const slip = clamp((Math.abs(wheel.slip) - 0.092) * 4.4, 0);
    const power = Math.max(braking, slip);
    if (power < 0.07) continue;
    const q = world.require(id, pose);
    const p = world.require(id, previousPose);
    const a = imprint(
      transformPoint(transform(p.position, p.rotation), wheel.position),
      r.distance,
    );
    const b = imprint(
      transformPoint(transform(q.position, q.rotation), wheel.position),
      r.distance,
    );
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const length = Math.hypot(dx, dy, dz);
    if (length < 0.019 || length > 1.56) continue;
    // A stationary strip stores its world tangent in the particle's three color channels.
    fx.marks.pool.emit(
      {
        origin: [a[0] + dx * 0.5, a[1] + dy * 0.5, a[2] + dz * 0.5],
        color: [dx, dy, dz],
        size: 0.244,
        life: 5.7,
        opacity: power,
      },
      1,
    );
    if (power < 0.12 || random() > 0.12 + power * 0.76) continue;
    const vx = telemetry.velocity[0] * 0.18,
      vz = telemetry.velocity[2] * 0.18;
    fx.smoke.pool.emit(
      {
        origin: [b[0], b[1] + 0.163, b[2]],
        velocity: [
          vx + random() * 1.72 - 0.86,
          0.611 + random() * 0.98,
          vz + random() * 1.72 - 0.86,
        ],
        gravity: [-0.337, 0.67, -0.3],
        life: 0.485 + random() * 0.417,
        size: 0.635 + random() * 0.492,
        endSize: 1.81 + random() * 0.88,
        opacity: power * (0.34 + random() * 0.362),
        color: [random(), random(), random()],
      },
      1,
    );
  }
}
const rubber: Vec3 = [0.009, 0.008, 0.009];
export function tireViews(fx: Layers, eye: Vec3) {
  fx.marks.pool.each((p) => {
    const [x, y, z] = p.color;
    const yaw = Math.atan2(x, z);
    const roadNow = road(station([p.x, p.y, p.z]));
    const angle = yaw - roadNow.yaw;
    const tilt = roadNow.bank * Math.cos(angle) - roadNow.grade * Math.sin(angle);
    const m = fx.marks.draw(rubber, p.opacity * (1 - (p.age / p.life) ** 3));
    m[0] = Math.cos(yaw) * p.startSize;
    m[1] = tilt * p.startSize;
    m[2] = -Math.sin(yaw) * p.startSize;
    m[8] = x * 1.045;
    m[9] = y * 1.045;
    m[10] = z * 1.045;
    m[12] = p.x;
    m[13] = p.y;
    m[14] = p.z;
  });
  fx.smoke.pool.each((p) => {
    const t = p.age / p.life;
    const size = p.startSize + (p.endSize - p.startSize) * t;
    const facing = Math.atan2(eye[0] - p.x, eye[2] - p.z);
    const sin = Math.sin(facing),
      cos = Math.cos(facing);
    const m = fx.smoke.draw(p.color, p.opacity * (1 - t * t));
    m[0] = size * cos;
    m[2] = -size * sin;
    m[4] = sin;
    m[5] = 0;
    m[6] = cos;
    m[8] = 0;
    m[9] = -size;
    m[10] = 0;
    m[12] = p.x;
    m[13] = p.y;
    m[14] = p.z;
  });
}
