import type { Vec3 } from "@crystal/geometry";
import { Frame } from "../solar/frame.ts";
import { forehead } from "./brow.ts";
import { alloy, basalt, carbon, gasket, porcelain, sides } from "./case.ts";
import { locks } from "./locks.ts";
import { saddle } from "./saddle.ts";
import { sidewalls } from "./service.ts";
import { aft, tub } from "./tub.ts";

function arch(t: number, z: number, offset = 0): Vec3 {
  const x = Math.sin(t),
    k = x * x;
  return [
    x * (0.997 + offset),
    (0.735 + offset + 0.232 * k) * Math.cos(t) - 0.044 - 0.161 * k ** 3,
    z + 0.142 * k,
  ];
}
function hoop(f: Frame) {
  const line = (z: number, offset = 0) =>
    Array.from({ length: 81 }, (_, i) => arch((i - 40) * 0.044, z, offset));
  f.pipe(line(-1.024), 0.025, carbon, 12);
  f.pipe(line(-1.044, -0.019), 0.012, gasket, 10);
  f.pipe(line(-1, 0.006), 0.009, basalt, 10);
  f.pipe(line(-1.015, -0.023), 0.004, alloy, 8);
  f.pipe(line(-1.004, 0.021), 0.005, porcelain, 8);
}
export function canopy() {
  const frame = new Frame();
  hoop(frame);
  forehead(frame, arch);
  aft(frame);
  tub(frame);
  sidewalls(frame);
  saddle(frame);
  for (const side of sides) {
    frame.pipe(
      [
        [side * 0.998, -0.344, -0.914],
        [side * 1.089, -0.362, -0.514],
        [side * 1.109, -0.335, 0.159],
        [side * 0.969, -0.303, 0.775],
      ],
      0.051,
      carbon,
      12,
    );
  }
  locks(frame);
  return frame.finish();
}
