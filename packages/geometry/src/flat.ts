import { assertFloat32Values, type Vec3 } from "@crystal/math";
import { Builder, white } from "./builder.ts";
import type { Paint } from "./types.ts";
import { positive } from "./validate.ts";

function face(out: Builder, center: Vec3, across: Vec3, up: Vec3, normal: Vec3) {
  const start = out.count;
  for (const v of [0, 1]) {
    for (const u of [0, 1]) {
      const x = u - 0.5,
        y = v - 0.5;
      out.vertex(
        [
          center[0] + x * across[0] + y * up[0],
          center[1] + x * across[1] + y * up[1],
          center[2] + x * across[2] + y * up[2],
        ],
        normal,
        u,
        v,
      );
    }
  }
  out.triangle(start, start + 1, start + 2);
  out.triangle(start + 1, start + 3, start + 2);
}

export function plane(width = 1, depth = 1, color: Paint = white) {
  positive(width, "width");
  positive(depth, "depth");
  const out = new Builder(4, 2, color);
  face(out, [0, 0, 0], [width, 0, 0], [0, 0, -depth], [0, 1, 0]);
  return out.finish();
}

export function box(size: Vec3 = [1, 1, 1], color: Paint = white) {
  assertFloat32Values(size, 3, "size");
  for (const side of size) positive(side, "side length");
  const [x, y, z] = size;
  const out = new Builder(24, 12, color);
  for (const sign of [-1, 1]) {
    face(out, [(sign * x) / 2, 0, 0], [0, 0, -sign * z], [0, y, 0], [sign, 0, 0]);
    face(out, [0, (sign * y) / 2, 0], [x, 0, 0], [0, 0, -sign * z], [0, sign, 0]);
    face(out, [0, 0, (sign * z) / 2], [sign * x, 0, 0], [0, y, 0], [0, 0, sign]);
  }
  return out.finish();
}
