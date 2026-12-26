import { camera, type Vec3 } from "@crystal/geometry";
import type { Pose } from "@crystal/physics";
import { clamp } from "./driving.ts";
import { chassisHeight, type Driver, roadPose, type Session } from "./field.ts";
import { smooth } from "./islands.ts";
import { road } from "./road.ts";

type Rig = { eye: Vec3; target: Vec3; fov: number };
const blend = (a: number, b: number, t: number) => a + (b - a) * t;
function join(a: Vec3, b: Vec3, t: number): Vec3 {
  if (!t) return a;
  if (t === 1) return b;
  return [blend(a[0], b[0], t), blend(a[1], b[1], t), blend(a[2], b[2], t)];
}
function showroom(aspect: number, clock: number): Rig {
  const portrait = smooth(1.32, 0.85, aspect);
  const orbit = 0.35 * Math.sin(clock * 0.38);
  const breathe = 0.127 * Math.sin(clock * 0.62);
  const horizontal = (angle: number, width: number) =>
    2 * Math.atan(Math.tan(angle * 0.5) * Math.max(1, width / aspect));
  return {
    eye: join(
      [-3.45 - orbit, 1.95 + breathe, -7.02 + orbit],
      [-4.21 - orbit, 2.31 + breathe, -8 + orbit],
      portrait,
    ),
    target: join([1.38, 0.611, -1.26], [0, 0.51, -0.295], portrait),
    fov: blend(horizontal(0.603, 16 / 9), horizontal(1.042, 0.52), portrait),
  };
}
function follow(s: Session, p: Driver, aspect: number): Rig {
  const tall = smooth(1.23, 0.72, aspect);
  const speed = smooth(4, 62, p.speed);
  // Brake input cuts boost instantly. Keep the optics bound to road speed so
  // the image stays continuous when the driver lifts at corner entry.
  const fast = smooth(30, 64, p.speed);
  const widen = 0.044 * speed + 0.083 * fast;
  const vibration = 0.004 * fast * Math.sin(s.clock * 53);
  const shake = s.crash * Math.cos(s.clock * 63) * 0.115;
  const h = shake + vibration;
  if (s.camera === 1)
    return {
      eye: [shake, 1.52 + h, -5.82],
      target: [0, 1.11, 5.86],
      fov: 0.78 + widen + tall * 0.52,
    };
  if (s.camera === 2)
    return {
      eye: [shake, 1.226 + h, 0.66],
      target: [0, 1.02, 15],
      fov: 0.947 + widen + tall * 0.386,
    };
  if (s.camera === 3)
    return {
      eye: [shake, 1.638 + h, 6.87],
      target: [0, 0.86, -0.9],
      fov: 0.76 + widen + tall * 0.44,
    };
  return {
    eye: [shake, 2.36 - 0.159 * fast + h, -6.81 + 0.286 * fast - 0.29 * tall],
    target: [0, 1.097 + 0.047 * speed - 0.237 * tall, 3.28 + 0.641 * fast],
    fov: 0.828 + widen + tall * 0.361,
  };
}
function take(s: Session, p: Driver, aspect: number) {
  const chase = follow(s, p, aspect);
  if (s.phase === "showcase") return showroom(aspect, s.clock);
  if (s.phase === "countdown") {
    const entry = showroom(aspect, 0);
    const t = smooth(0.05, 1.87, s.clock);
    const rig = s.camera === 2 || s.camera === 3 ? follow({ ...s, camera: 0 }, p, aspect) : chase;
    if (t === 1) return s.clock > 2.75 ? chase : rig;
    return {
      eye: join(entry.eye, rig.eye, t),
      target: join(entry.target, rig.target, t),
      fov: blend(entry.fov, rig.fov, t),
    };
  }
  return s.phase === "finish" ? podium(chase, s, aspect) : chase;
}

function podium(chase: Rig, s: Session, aspect: number): Rig {
  const w = smooth(0.096, 1.802, s.summary);
  if (!w) return chase;
  const portrait = smooth(1.32, 1.07, aspect);
  const u = s.summary * 0.339;
  const angle = 0.653 + 0.166 * Math.sin(u);
  const reverse = s.camera === 3;
  const yaw = blend(reverse ? Math.PI : 0, angle, w);
  const slide = blend(
    reverse ? chase.eye[2] : -chase.eye[2],
    9.369 + 0.371 * Math.sin(u) + portrait * 0.291,
    w,
  );
  const shift = smooth(1.07, 1.57, aspect) * 1.976 * w;
  const ahead = (1 - w) * chase.target[2] * (reverse ? -1 : 1);
  // Lift out of the bonnet and swing a reverse camera around the car.
  const lift = Math.sin(w * Math.PI) * (s.camera === 2 ? 1.16 : 0.227);
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  return {
    eye: [
      slide * sin + chase.eye[0] * (1 - w),
      blend(chase.eye[1], 1.699 + 0.228 * Math.sin(u), w) + lift,
      -slide * cos,
    ],
    target: [
      shift * cos - ahead * sin,
      blend(chase.target[1], 0.938 + portrait * 1.534, w),
      shift * sin + ahead * cos,
    ],
    fov: blend(
      chase.fov,
      0.604 + smooth(1.37, 0.752, aspect) * 0.49 + smooth(0.56, 0.415, aspect) * 0.065,
      w,
    ),
  };
}

export function raceCamera(s: Session, p: Driver, origin: Vec3, aspect: number) {
  const config = take(s, p, aspect);
  const segment = road(p.distance);
  const [spin, elevation] = s.look;
  const grade = segment.grade;
  const yaw = segment.yaw;
  const drift = clamp(Math.sin(p.heading - yaw), -0.51, 0.51);
  const pace = s.phase === "race" && s.camera < 2 ? smooth(12, 54, p.speed) : 0;
  const ahead = pace ? road(p.distance + Math.min(23, p.speed * 0.36)).yaw - yaw : 0;
  const lead = pace * 0.414 * ahead * Math.cos(spin * 0.5) ** 2;
  const heading = yaw + drift * (s.camera === 2 ? 1 : 0.26) + spin + lead;
  const sin = Math.sin(heading),
    cos = Math.cos(heading);
  const bank = segment.bank;
  const cx = origin[0],
    cz = origin[2];
  const cy = origin[1] - chassisHeight;
  function project([x, y, z]: Vec3, isEye: boolean): Vec3 {
    // Orbit about the rear axle so the near bumper stays central on phones.
    const lateral = x + 1.4 * lead;
    const height = y + grade * z + bank * lateral;
    const across = lateral * cos + z * sin,
      along = z * cos - lateral * sin;
    const lane = p.lane + across * Math.cos(yaw) - along * Math.sin(yaw);
    const move = isEye ? clamp(lane, -7.46, 7.46) - lane : 0;
    const extra = isEye ? (Math.abs(z) + 2.4) * Math.sin(elevation) : 0;
    const floor =
      segment.y +
      bank * clamp(lane, -7.46, 7.46) +
      grade * (along * Math.cos(yaw) + across * Math.sin(yaw));
    const posY = isEye ? clamp(cy + height + extra, floor + 0.72, floor + 6.51) : cy + height;
    return [cx + across + move * Math.cos(yaw), posY, cz + along - move * Math.sin(yaw)];
  }
  const tilt = (0.32 + 0.093 * pace) * bank;
  return camera({
    position: project(config.eye, true),
    target: project(config.target, false),
    up: [-Math.cos(yaw) * tilt, 1, Math.sin(yaw) * tilt],
    fovY: config.fov,
    aspect,
    near: 0.076,
    far: 3950,
  });
}

export function chaseView(s: Session, p: Driver, pose: Pose, aspect: number, lag: number) {
  const driver = { ...p, ...roadPose(pose, p.distance) };
  const now = { ...s, clock: Math.max(0, s.clock - lag), summary: Math.max(0, s.summary - lag) };
  return { camera: raceCamera(now, driver, pose.position, aspect), distance: driver.distance };
}
