import type { Color } from "@crystal/geometry";
import { amber, coal, Frame, frost, iron, ivory, orange, steel } from "../solar/frame.ts";
import { mount, type Port, signs } from "./site.ts";

const white: Color = [1, 0.874, 0.687, 0.5];
export const masts = [
  [-13.761, -9.35],
  [13.761, -9.35],
  [-13.743, 11.551],
  [13.743, 11.551],
] as const;

function luminaire() {
  const d = new Frame();
  d.hull(
    [
      [-0.242, 0, 0, 0.61, 0.612],
      [0.047, 0, 0, 0.579, 0.571],
      [0.486, 0, 0, 0.394, 0.416],
    ],
    iron,
  );
  d.block([0, 0.749, 0], [0.597, 0.928, 0.581], orange, 0.069);
  d.block([0, 1.305, 0], [0.342, 0.714, 0.342], iron, 0.081);
  d.block([0, 4.317, 0], [0.211, 5.952, 0.243], ivory, 0.057);
  d.block([0, 4.927, -0.116], [0.093, 5.126, 0.119], iron);
  for (const y of [1.549, 3.847, 5.218]) d.block([0, y, 0], [0.309, 0.17, 0.402], iron, 0.037);
  d.block([0, 6.973, 0.077], [0.436, 0.723, 0.477], orange, 0.071);
  d.block([0, 7.247, 0.216], [1.837, 0.431, 0.463], iron, 0.098);
  d.block([0, 7.046, 0.267], [1.944, 0.117, 0.453], ivory, 0.036);
  d.block([0, 7.584, 0.211], [0.043, 0.383, 0.053], steel);
  d.drum([0, 7.84, 0.211], 0.085, 0.177, amber, 0.095, 12);
  for (const s of signs) {
    d.block([0.574 * s, 7.169, 0.602], [1.046, 0.926, 0.326], coal, 0.114, [0.481, 0, 0]);
    for (let i = 0; i < 2; i++) {
      const h = i - 0.5;
      d.block(
        [0.575 * s, 7.057 + h * 0.33, 0.761 + h * 0.179],
        [0.876, 0.317, 0.103],
        i === 0 ? white : frost,
        0.041,
        [0.481, 0, 0],
      );
    }
    d.block([1.049 * s, 7.112, 0.498], [0.112, 0.735, 0.625], steel, 0.042, [0.481, 0, 0]);
    d.block([s * 0.236, 0.741, 0.303], [0.051, 0.669, 0.088], amber);
  }
  return d.finish();
}
function canopy() {
  const d = new Frame();
  for (const s of signs) {
    const x = s * 10.131;
    d.block([x, 16.091, 54], [0.211, 0.439, 36.563], coal);
    for (let j = 0; j < 6; j++) {
      const z = 37.66 + j * 6.539;
      d.block([x, 15.797, z], [0.783, 0.361, 4.319], iron, 0.061);
      d.block([x, 15.603, z], [0.543, 0.101, 3.923], white, 0.031);
      for (const e of signs) {
        d.beam(
          [x, 15.86, z + 1.854 * e],
          [x + 1.26 * e, 18.919, z + 1.854 * e],
          0.057,
          0.087,
          steel,
        );
        d.block([x, 15.581, z + 1.793 * e], [0.769, 0.184, 0.174], steel);
      }
    }
    for (const y of [11.26, 12.03]) d.block([s * 18.821, y, 54], [0.211, 0.251, 35.41], orange);
  }
  return d.finish();
}
export function beacons(port: Port) {
  port.add(
    luminaire(),
    masts.map(([x, z]) => mount(x, 0, z, Math.atan2(-x, -z))),
  );
  port.add(canopy(), undefined, { range: 587 });
}
