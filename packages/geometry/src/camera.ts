import { multiply } from "./matrix.ts";
import type { Vec3 } from "./types.ts";
import { finite } from "./validate.ts";
import { cross, dot, normalize, subtract } from "./vector.ts";

export function lookAt(eye: Vec3, target: Vec3, up: Vec3 = [0, 1, 0]) {
  const z = normalize(subtract(eye, target));
  const axis = cross(normalize(up), z);
  const fallback: Vec3 = Math.abs(z[2]) < 0.9 ? [0, 0, -1] : [0, 1, 0];
  const x = normalize(dot(axis, axis) < 1e-12 ? cross(fallback, z) : axis);
  const y = cross(z, x);
  return new Float32Array([
    x[0],
    y[0],
    z[0],
    0,
    x[1],
    y[1],
    z[1],
    0,
    x[2],
    y[2],
    z[2],
    0,
    -dot(x, eye),
    -dot(y, eye),
    -dot(z, eye),
    1,
  ]);
}

export function perspective(
  fovY: number,
  aspect: number,
  near: number,
  far: number,
  invertedDepth = false,
) {
  finite([fovY, aspect, near, far], 4, "perspective");
  if (fovY <= 0 || fovY >= Math.PI || aspect <= 0 || near <= 0 || far <= near)
    throw new RangeError("Invalid perspective frustum");
  const f = 1 / Math.tan(fovY / 2),
    z = invertedDepth ? near / (far - near) : far / (near - far);
  const translation = (invertedDepth ? far : near) * z;
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, z, -1, 0, 0, translation, 0]);
}

export function orthographic(
  left: number,
  right: number,
  bottom: number,
  top: number,
  near: number,
  far: number,
  invertedDepth = false,
) {
  finite([left, right, bottom, top, near, far], 6, "orthographic");
  if (right <= left || top <= bottom || far <= near)
    throw new RangeError("Invalid orthographic bounds");
  const width = right - left,
    height = top - bottom,
    z = (invertedDepth ? -1 : 1) / (near - far);
  return new Float32Array([
    2 / width,
    0,
    0,
    0,
    0,
    2 / height,
    0,
    0,
    0,
    0,
    z,
    0,
    -(right + left) / width,
    -(top + bottom) / height,
    (invertedDepth ? far : near) * z,
    1,
  ]);
}

export interface CameraOptions {
  position: Vec3;
  target: Vec3;
  aspect: number;
  up?: Vec3;
  fovY?: number;
  near?: number;
  far?: number;
  invertedDepth?: boolean;
}

export function camera({
  position,
  target,
  aspect,
  up,
  fovY = Math.PI / 3,
  near = 0.1,
  far = 1000,
  invertedDepth = false,
}: CameraOptions) {
  const view = lookAt(position, target, up);
  return {
    position,
    invertedDepth,
    viewProjection: multiply(perspective(fovY, aspect, near, far, invertedDepth), view),
  };
}
