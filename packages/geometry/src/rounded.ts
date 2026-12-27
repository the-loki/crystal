import { addScaled, assertFloat32Values, normalize, subtract, type Vec3 } from "@crystal/math";
import { Builder, white } from "./builder.ts";
import { grid } from "./surface.ts";
import type { Paint } from "./types.ts";
import { positive, segments } from "./validate.ts";

function coordinate(t: number, length: number, radius: number, steps: number) {
  const inset = (Math.min(t, 1 - t) * steps * radius) / Math.floor(steps / 2);
  return (t < 0.5 ? -1 : 1) * (length / 2 - inset);
}

function roundedFace(
  out: Builder,
  size: Vec3,
  radius: number,
  steps: number,
  axis: number,
  sign: number,
) {
  const a = (axis + 1) % 3,
    b = (axis + 2) % 3;
  const p: [number, number, number] = [0, 0, 0];
  const extent: [number, number, number] = [
    size[0] / 2 - radius,
    size[1] / 2 - radius,
    size[2] / 2 - radius,
  ];
  p[axis] = (sign * size[axis]) / 2;
  grid(out, steps, steps, (u, v) => {
    p[a] = sign * coordinate(u, size[a], radius, steps);
    p[b] = coordinate(v, size[b], radius, steps);
    const inner: Vec3 = [
      Math.max(-extent[0], Math.min(extent[0], p[0])),
      Math.max(-extent[1], Math.min(extent[1], p[1])),
      Math.max(-extent[2], Math.min(extent[2], p[2])),
    ];
    const normal = normalize(subtract(p, inner));
    out.vertex(
      addScaled(inner, normal, radius),
      normal,
      0.5 + (sign * p[a]) / size[a],
      0.5 + p[b] / size[b],
    );
  });
}

export function roundedBox(size: Vec3, radius: number, subdivisions = 2, color: Paint = white) {
  assertFloat32Values(size, 3, "size");
  positive(radius, "corner radius");
  if (radius > Math.min(...size) / 2)
    throw new RangeError("Corner radius exceeds the shortest half extent");
  segments(subdivisions, 1);
  const steps = subdivisions * 2 + 1;
  const out = new Builder(6 * (steps + 1) ** 2, 12 * steps * steps, color);
  for (let axis = 0; axis < 3; axis++) {
    roundedFace(out, size, radius, steps, axis, 1);
    roundedFace(out, size, radius, steps, axis, -1);
  }
  return out.finish();
}
