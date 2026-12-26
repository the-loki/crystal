import type { Builder } from "./builder.ts";
import type { Vec3 } from "./types.ts";
import { cross } from "./vector.ts";

export function disc(
  out: Builder,
  sides: number,
  center: Vec3,
  radius: number,
  axis: Vec3,
  normal: Vec3,
) {
  const second = cross(normal, axis);
  const base = out.count;
  out.vertex(center, normal, 0.5, 0.5);
  for (let i = 0; i < sides; i++) {
    const angle = (2 * Math.PI * i) / sides;
    const a = Math.cos(angle),
      b = Math.sin(angle);
    out.vertex(
      [
        center[0] + radius * (a * axis[0] + b * second[0]),
        center[1] + radius * (a * axis[1] + b * second[1]),
        center[2] + radius * (a * axis[2] + b * second[2]),
      ],
      normal,
      a * 0.5 + 0.5,
      b * 0.5 + 0.5,
    );
  }
  for (let i = 0; i < sides; i++) {
    out.triangle(base, base + 1 + i, base + 1 + ((i + 1) % sides));
  }
}
