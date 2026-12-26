import { component, type Entity, type World } from "@crystal/core";
import type { Quat, Vec3 } from "./types.ts";

export interface Pose {
  position: Vec3;
  rotation: Quat;
}
export const pose = component<Pose>("physics.pose");
export const previousPose = component<Pose>("physics.previous");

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
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1)
    throw RangeError("Expected an interpolation fraction from 0 to 1");
  const current = world.get(id, pose);
  if (!current) throw Error(`Missing pose for entity ${id}`);
  const previous = world.get(id, previousPose);
  if (!previous || alpha === 1) return { ...current };
  const a = previous.position,
    b = current.position,
    s = 1 - alpha;
  return {
    position: [a[0] * s + b[0] * alpha, a[1] * s + b[1] * alpha, a[2] * s + b[2] * alpha],
    rotation: slerp(previous.rotation, current.rotation, alpha),
  };
}
