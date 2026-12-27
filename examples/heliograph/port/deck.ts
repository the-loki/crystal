import { type Color, lathe, transform, type Vec3 } from "@crystal/geometry";
import { ceramic, coal, concrete, Frame, iron, ivory, orange, steel, tau } from "../solar/frame.ts";
import { local, type Port, signs } from "./site.ts";

function rim(d: Frame, inner: number, outer: number, y: number, paint: Color) {
  d.add(
    lathe(
      [
        [outer, -0.094],
        [outer, y - 0.023],
        [outer - 0.009, y],
        [inner + 0.009, y],
        [inner, y - 0.023],
        [inner, -0.094],
      ],
      144,
      paint,
    ),
  );
}
export function radial(angle: number, r: number, y: number): Vec3 {
  return [r * Math.sin(angle), y, r * Math.cos(angle)];
}
function disc() {
  const d = new Frame();
  d.drum([0, -0.081, 0], 11.26, 0.061, coal, 11.19, 144);
  d.drum([0, -0.05, 0], 3.57, 0.1, steel, 3.57, 128);
  rim(d, 3.59, 3.785, -0.005, coal);
  rim(d, 3.807, 4.164, -0.01, ceramic);
  rim(d, 4.19, 6.268, -0.008, iron);
  rim(d, 6.291, 6.59, -0.006, ivory);
  rim(d, 6.62, 7.043, -0.006, coal);
  rim(d, 7.07, 8.623, -0.015, steel);
  rim(d, 8.652, 8.861, -0.011, orange);
  rim(d, 8.886, 9.973, -0.026, iron);
  rim(d, 10.03, 10.261, -0.011, steel);
  rim(d, 10.29, 11.04, -0.038, coal);
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    d.block(radial(a, 9.4, -0.011), [0.078, 0.032, 0.976], i % 6 ? steel : orange, 0, [0, a, 0]);
    if (i % 3 === 0)
      d.block(radial(a, 10.642, -0.047), [1.136, 0.057, 0.382], ceramic, 0, [0, a, 0]);
  }
  return d.finish();
}
// The intake frame seats in the steel band. The louvres are shallow enough
// to walk over while leaving an open gap below each leading edge.
function intake() {
  const d = new Frame();
  d.hull(
    [
      [-0.046, 0, 0, 0.866, 0.501],
      [-0.001, 0, 0, 0.841, 0.476],
    ],
    iron,
  );
  d.hull(
    [
      [-0.031, 0, 0, 0.744, 0.414],
      [0.008, 0, 0, 0.728, 0.399],
    ],
    coal,
  );
  for (let i = 0; i < 12; i++)
    d.block([(i - 5.5) * 0.112, 0.016, 0], [0.053, 0.038, 0.742], steel, 0, [0, 0, 0.387]);
  for (const s of signs) {
    for (const k of signs) {
      const anchor = [s * 0.771, 0.001, k * 0.269] as const;
      d.drum(anchor, 0.046, 0.026, coal, 0.056, 12);
      d.drum([anchor[0], 0.015, anchor[2]], 0.026, 0.019, ceramic, 0.023, 6);
    }
    d.block([s * 0.775, 0.009, 0], [0.067, 0.039, 0.223], orange);
  }
  return d.finish();
}
export function deck(port: Port) {
  const d = new Frame();
  const base = Math.min(-0.42, port.ground(0, 0) - 0.16);
  d.hull(
    [
      [base, 0, 0, 75, 81],
      [-0.127, 0, 0, 74.71, 80.71],
    ],
    concrete,
    0.212,
  );
  port.add(d.finish(), undefined, { variant: 1601, shadow: false });
  port.add(disc(), undefined, { variant: 1602, shadow: false });
  const ring = [];
  for (let i = 0; i < 16; i++) {
    const angle = ((i + 0.5) * tau) / 16;
    const [x, y, z] = radial(angle, 7.874, 0);
    if (Math.abs(z) > 3.6) ring.push({ model: transform(local(x, y, z), [0, angle, 0]) });
  }
  port.add(intake(), ring, { range: 224, shadow: false });
}
