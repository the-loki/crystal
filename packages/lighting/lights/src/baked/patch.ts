import type { Vec3 } from "@crystal/renderer";

export interface Plane {
  origin: Vec3;
  u: Vec3;
  v: Vec3;
}
export interface Receiver extends Plane {
  normal: Vec3;
}
export interface Patch extends Receiver {
  albedo: Vec3;
  irradiance: Vec3;
}
export function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function offset(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function point({ origin, u, v }: Plane, x: number, y: number): Vec3 {
  return [
    origin[0] + x * u[0] + y * v[0],
    origin[1] + x * u[1] + y * v[1],
    origin[2] + x * u[2] + y * v[2],
  ];
}

export function area(plane: Plane) {
  const value = Math.hypot(...cross(plane.u, plane.v));
  if (!(value > 0) || !Number.isFinite(value) || !plane.origin.every(Number.isFinite))
    throw RangeError("Invalid patch area or position");
  return value;
}
export function direction(receiver: Receiver): Vec3 {
  const { normal } = receiver;
  const length = Math.hypot(...normal);
  const alignment =
    Math.abs(dot(normal, cross(receiver.u, receiver.v))) / (length * area(receiver));
  if (!(alignment > 0.99999))
    throw RangeError("Expected a nonzero patch normal perpendicular to both edges");
  return [normal[0] / length, normal[1] / length, normal[2] / length];
}
export function reflectedLight(patch: Patch): Vec3 {
  const { albedo, irradiance } = patch;
  if (
    albedo.some((a) => a < 0 || a > 1 || !Number.isFinite(a)) ||
    irradiance.some((i) => i < 0 || !Number.isFinite(i))
  )
    throw RangeError("Invalid albedo or irradiance");
  return [albedo[0] * irradiance[0], albedo[1] * irradiance[1], albedo[2] * irradiance[2]];
}
function samplePatch(patch: Patch, samples: number) {
  const reflected = reflectedLight(patch);
  const normal = direction(patch);
  const weight = area(patch) / (Math.PI * samples * samples);
  const values = [];
  for (let j = 0; j < samples; j++) {
    for (let i = 0; i < samples; i++) {
      const position = point(patch, (i + 0.5) / samples, (j + 0.5) / samples);
      values.push({ position, normal, weight, reflected });
    }
  }
  return values;
}

function occluder(plane: Plane) {
  const size = area(plane);
  const n = cross(plane.u, plane.v);
  const dualU = cross(plane.v, n);
  const dualV = cross(n, plane.u);
  const limit = size * size;
  return (origin: Vec3, ray: Vec3) => {
    const denominator = dot(ray, n);
    if (denominator === 0) return false;
    const start = offset(origin, plane.origin);
    const t = -dot(start, n) / denominator;
    if (t <= 1e-6 || t >= 1 - 1e-6) return false;
    const u = dot(start, dualU) + t * dot(ray, dualU);
    const v = dot(start, dualV) + t * dot(ray, dualV);
    return u >= 0 && u <= limit && v >= 0 && v <= limit;
  };
}

export function bounce(patches: readonly Patch[], blockers: readonly Plane[], samples: number) {
  if (!Number.isSafeInteger(samples) || samples < 1) throw RangeError("Invalid bake dimensions");
  const senders = patches.flatMap((p) => samplePatch(p, samples));
  const obstacles = [...patches, ...blockers].map(occluder);
  return (origin: Vec3, normal: Vec3) => {
    const color = [0, 0, 0];
    let sum = 0;
    for (const sender of senders) {
      const ray = offset(sender.position, origin);
      const from = -dot(sender.normal, ray);
      const to = dot(normal, ray);
      if (from <= 0 || to <= 0 || obstacles.some((blocks) => blocks(origin, ray))) continue;
      const squared = dot(ray, ray);
      const factor = (from * to * sender.weight) / (squared * squared);
      sum += factor;
      for (let i = 0; i < 3; i++) color[i] += factor * sender.reflected[i];
    }
    // A close, coarsely sampled source can overestimate the hemisphere's solid angle.
    return color.map((channel) => Math.min(65504, channel / Math.max(1, sum)));
  };
}
