import type { Quat, Vec3 } from "@crystal/geometry";
import type { PostOptions } from "@crystal/post";

type Box = { type: "box"; center: Vec3; halfExtents: Vec3; rotation?: Quat };
type Capsule = { type: "capsule"; a: Vec3; b: Vec3; radius: number };
export type VolumeShape =
  { type: "global" } | { type: "sphere"; center: Vec3; radius: number } | Box | Capsule;
export type VolumePost = Omit<PostOptions, "antialias" | "upscale">;
export interface Volume {
  shape: VolumeShape;
  enabled?: boolean;
  priority?: number;
  blendRadius?: number;
  weight?: number;
  post?: VolumePost;
  params?: Readonly<Record<string, number>>;
}

export function point(p: Vec3) {
  if (p.length !== 3 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2]))
    throw RangeError("Invalid volume point");
}

export function validate(shape: VolumeShape) {
  if (shape.type === "global") return;
  if (shape.type === "capsule") {
    point(shape.a);
    point(shape.b);
  } else point(shape.center);
  if (shape.type === "box") {
    point(shape.halfExtents);
    if (Math.min(...shape.halfExtents) <= 0) throw RangeError("Invalid box extents");
    const q = shape.rotation;
    if (q) {
      const length = Math.hypot(...q);
      if (q.length !== 4 || !length || !Number.isFinite(length))
        throw RangeError("Invalid box rotation");
    }
  } else if (!(shape.radius > 0 && Number.isFinite(shape.radius)))
    throw RangeError("Invalid radius");
}

export function controls({ weight = 1, blendRadius = 0, priority = 0 }: Volume) {
  if (
    !(weight >= 0 && weight <= 1 && Number.isFinite(weight)) ||
    !Number.isFinite(blendRadius) ||
    blendRadius < 0 ||
    !Number.isFinite(priority)
  )
    throw RangeError("Invalid volume controls");
}

function boxDistance({ center, halfExtents, rotation: q }: Box, p: Vec3) {
  let x = p[0] - center[0],
    y = p[1] - center[1],
    z = p[2] - center[2];
  if (q) {
    // Rotate by the conjugate to measure Euclidean distance in the box frame.
    let a = q[0],
      b = q[1],
      c = q[2],
      w = q[3],
      k = 2 / (a * a + b * b + c * c + w * w);
    // A finite quaternion can still overflow or underflow when squared.
    if (!Number.isFinite(k) || k === 0) {
      const n = Math.hypot(a, b, c, w);
      a /= n;
      b /= n;
      c /= n;
      w /= n;
      k = 2 / (a * a + b * b + c * c + w * w);
    }
    const tx = k * (b * z - c * y),
      ty = k * (c * x - a * z),
      tz = k * (a * y - b * x);
    x += b * tz - c * ty - w * tx;
    y += c * tx - a * tz - w * ty;
    z += a * ty - b * tx - w * tz;
  }
  x = Math.abs(x) - halfExtents[0];
  y = Math.abs(y) - halfExtents[1];
  z = Math.abs(z) - halfExtents[2];
  return (
    Math.min(0, Math.max(x, y, z)) + Math.hypot(Math.max(0, x), Math.max(0, y), Math.max(0, z))
  );
}

function capsuleDistance({ a, b, radius }: Capsule, p: Vec3) {
  const x = p[0] - a[0],
    y = p[1] - a[1],
    z = p[2] - a[2];
  const u = b[0] - a[0],
    v = b[1] - a[1],
    w = b[2] - a[2],
    d = u * u + v * v + w * w;
  const t = d ? Math.min(1, Math.max(0, (x * u + y * v + z * w) / d)) : 0;
  return Math.hypot(x - t * u, y - t * v, z - t * w) - radius;
}

export function distance(shape: VolumeShape, p: Vec3) {
  switch (shape.type) {
    case "global":
      return -Infinity;
    case "box":
      return boxDistance(shape, p);
    case "capsule":
      return capsuleDistance(shape, p);
    case "sphere": {
      const c = shape.center;
      return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - shape.radius;
    }
  }
}

export function influence({ shape, enabled = true, weight = 1, blendRadius = 0 }: Volume, p: Vec3) {
  if (!enabled || weight === 0) return 0;
  const d = distance(shape, p);
  if (d <= 0) return weight;
  return d < blendRadius ? weight * (1 - d / blendRadius) : 0;
}

export function volumeDistance(shape: VolumeShape, position: Vec3) {
  point(position);
  validate(shape);
  return distance(shape, position);
}

export function volumeWeight(value: Volume, position: Vec3) {
  point(position);
  validate(value.shape);
  controls(value);
  return influence(value, position);
}
