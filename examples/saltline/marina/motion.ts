import { transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";

export function seaHeight(x: number, z: number, t: number) {
  return (
    0.065 * Math.sin(0.31 * x + 0.13 * z + 0.88 * t) +
    0.05 * Math.sin(0.35 * z - 0.11 * x - 1.08 * t)
  );
}

function place(
  m: Float32Array,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number,
  size: number,
  flip: number,
) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw),
    p = Math.sin(pitch),
    q = Math.cos(pitch),
    a = Math.cos(roll),
    b = Math.sin(roll);
  m[0] = (c * a + s * p * b) * size * flip;
  m[1] = q * b * size * flip;
  m[2] = (c * p * b - s * a) * size * flip;
  m[4] = (s * p * a - c * b) * size;
  m[5] = q * a * size;
  m[6] = (s * b + c * p * a) * size;
  m[8] = s * q * size;
  m[9] = -p * size;
  m[10] = c * q * size;
  m[12] = x;
  m[13] = y;
  m[14] = z;
}

export type Pose = (t: number, m: Float32Array) => void;
export function fixed(x: number, y: number, z: number, yaw = 0, size = 1): Pose {
  return (_, m) => place(m, x, y, z, yaw, 0, 0, size, 1);
}

export function moored(x: number, z: number, yaw: number, size = 1, lean = 0): Pose {
  return (t, m) => {
    const wave = x * 0.51 + z * 0.07 + t * 1.11;
    place(
      m,
      x,
      seaHeight(x, z, t),
      z,
      yaw + 0.013 * Math.cos(wave * 0.57),
      0.009 * Math.sin(wave),
      lean + 0.025 * Math.cos(wave),
      size,
      1,
    );
  };
}

export interface Lane {
  x: number;
  z: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  size: number;
}
export const flagship: Lane = { x: -306, z: 557, rx: 42, rz: 108, speed: 0.033, phase: 0, size: 1 };
export function cruise(lane: Lane, trail = false, lean = 0): Pose {
  const { x, z, rx, rz, speed, phase, size } = lane;
  return (t, m) => {
    const a = t * speed + phase,
      cos = Math.cos(a),
      sin = Math.sin(a);
    const X = x + rx * cos,
      Z = z + rz * sin;
    const yaw = Math.atan2(-rx * speed * sin, rz * speed * cos);
    if (trail) {
      place(m, X, 0.149, Z, yaw, 0, 0, size, 1);
    } else {
      place(
        m,
        X,
        0.67 * seaHeight(X, Z, t),
        Z,
        yaw,
        0.008 * Math.sin(0.873 * t + phase),
        lean + 0.013 * Math.cos(1.19 * t + phase),
        size,
        1,
      );
    }
  };
}

export function glide(x: number, y: number, z: number, j: number, wing = 0): Pose {
  const a = j * 0.81,
    size = 1.39 + (j % 4) * 0.103;
  return (t, m) => {
    const shift = t * 0.117 + a;
    const X = x + Math.cos(shift) * 73 + j * 2;
    const Y = y + Math.sin(0.278 * t + a) * 3.1 + j * 0.757;
    const Z = z + Math.sin(shift) * 59 + j * 3.15;
    const yaw = Math.atan2(-73 * Math.sin(shift), 59 * Math.cos(shift));
    const roll = -0.245 + 0.08 * Math.sin(shift * 2);
    const flap = 0.3 + 0.485 * Math.sin(8.15 * t + a) * Math.max(0, Math.sin(0.87 * t + a));
    place(m, X, Y, Z, yaw, -0.044, roll + wing * flap, size, wing || 1);
  };
}

interface Actor {
  item: Instance;
  pose: Pose;
  min: number;
  max: number;
}
export class Fleet {
  readonly visible: Instance[] = [];
  get size() {
    return this.actors.length;
  }
  private readonly actors: Actor[] = [];
  add(id: string, pose: Pose, max: number, min = 0, tint: Vec3 = [1, 1, 1]) {
    const item = { motionId: `marina/${id}`, model: transform(), tint };
    this.actors.push({ item, pose, min: min * min, max: max * max });
  }
  update(t: number, camera: Vec3) {
    this.visible.length = 0;
    for (const actor of this.actors) {
      const m = actor.item.model;
      actor.pose(t, m);
      const d = (m[12] - camera[0]) ** 2 + (m[13] - camera[1]) ** 2 + (m[14] - camera[2]) ** 2;
      if (d >= actor.min && d < actor.max) this.visible.push(actor.item);
    }
  }
}
