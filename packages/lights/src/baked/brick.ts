/// <reference lib="es2025.float16" preserve="true" />
import type { Vec3 } from "@crystal/renderer";
import type { Patch, Plane } from "./patch.ts";
import { type Integration, integrator } from "./projected.ts";

interface Bounds {
  min: Vec3;
  max: Vec3;
  grid: Vec3;
}
export interface IrradianceBrick extends Bounds {
  pixels: Float16Array<ArrayBuffer>;
}
export interface IrradianceBake extends Bounds {
  patches: readonly Patch[];
  blockers?: readonly Plane[];
  samples?: number;
  integration?: Integration;
}

function vector(v: Vec3) {
  return v.length === 3 && v.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e11);
}

export function probeBytes(grid: Vec3) {
  const probes = grid[0] * grid[1] * grid[2];
  if (grid.length !== 3 || grid.some((x) => !Number.isSafeInteger(x) || x < 1) || probes > 2 ** 21)
    throw RangeError("Invalid irradiance grid");
  return probes * 48;
}
function bounds({ min, max }: Pick<Bounds, "min" | "max">) {
  if (
    !vector(min) ||
    !vector(max) ||
    min.some((v, i) => Math.fround(max[i]) - Math.fround(v) < 1e-5)
  )
    throw RangeError("Invalid irradiance bounds");
}

export function verify({ min, max, grid, pixels }: IrradianceBrick) {
  bounds({ min, max });
  if (
    !(pixels instanceof Float16Array) ||
    !(pixels.buffer instanceof ArrayBuffer) ||
    pixels.byteLength !== probeBytes(grid)
  )
    throw RangeError("Invalid irradiance payload");
}
export function validatePoint(point: Vec3, normal: Vec3) {
  if (!vector(point)) throw RangeError("Invalid irradiance point");
  if (!vector(normal) || Math.hypot(...normal) < 1e-6)
    throw RangeError("Invalid irradiance normal");
}

const faces: Vec3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export function bakeIrradiance({
  min,
  max,
  grid,
  patches,
  blockers = [],
  samples = 4,
  integration,
}: IrradianceBake): IrradianceBrick {
  bounds({ min, max });
  const bytes = probeBytes(grid);
  const indirect = integrator(patches, blockers, samples, integration);
  const [width, height, depth] = grid;
  const pixels = new Float16Array(bytes / 2);
  const at = (i: number, axis: number) =>
    min[axis] + ((max[axis] - min[axis]) * (i + 0.5)) / grid[axis];
  for (let z = 0; z < depth; z++)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const origin: Vec3 = [at(x, 0), at(y, 1), at(z, 2)];
        for (let face = 0; face < 6; face++) {
          const index = ((z * height + y) * 6 + face) * width + x;
          pixels.set([...indirect(origin, faces[face]), 1], index * 4);
        }
      }
    }
  return { min, max, grid, pixels };
}

export function sampleIrradiance(
  { min, max, grid, pixels }: IrradianceBrick,
  point: Vec3,
  normal: Vec3,
): Vec3 {
  verify({ min, max, grid, pixels });
  validatePoint(point, normal);
  const length = Math.hypot(...normal);
  if (point.some((v, i) => v < min[i] || v >= max[i])) return [0, 0, 0];
  const uvw = point.map((v, i) =>
    Math.max(0, Math.min(grid[i] - 1, ((v - min[i]) / (max[i] - min[i])) * grid[i] - 0.5)),
  );
  const color: [number, number, number] = [0, 0, 0];
  const neighbors = (t: number) => {
    const base = Math.floor(t);
    const blend = t - base;
    return [
      [base, 1 - blend],
      [Math.ceil(t), blend],
    ];
  };
  for (const [z, wz] of neighbors(uvw[2]))
    for (const [y, wy] of neighbors(uvw[1])) {
      for (const [x, wx] of neighbors(uvw[0])) {
        for (let axis = 0; axis < 3; axis++) {
          const face = 2 * axis + Number(normal[axis] < 0);
          const weight = (normal[axis] / length) ** 2 * wx * wy * wz;
          const index = ((z * grid[1] + y) * 6 + face) * grid[0] + x;
          for (let c = 0; c < 3; c++) color[c] += pixels[index * 4 + c] * weight;
        }
      }
    }
  return color;
}
