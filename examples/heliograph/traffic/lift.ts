import { surface, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  coal,
  Frame,
  iron,
  ivory,
  type Landing,
  petrol,
  sides,
  steel,
  tau,
  vermilion,
} from "./routes.ts";

export const axialLength = 282;
export function envelope(u: number, v: number, margin = 0): Vec3 {
  const q = -Math.cos(Math.PI * u),
    a = tau * (v - 0.25);
  const k = Math.sin(Math.PI * u) ** 0.902 * (0.96 + 0.17 * q);
  const fluting = 1 + 0.026 * Math.cos(4 * a) - 0.033 * Math.cos(2 * a);
  const width = (103 * k + margin) * fluting;
  const height = (75 * k + margin) * (1 - 0.045 * Math.cos(4 * a));
  return [axialLength * q, Math.sin(a) * height - 3 - 9 * q + 9 * q * q, width * Math.cos(a)];
}
function frame() {
  const f = new Frame();
  f.drum([280, -3, 0], 8, 7, iron, 9, 32, across);
  f.drum([283, -3, 0], 5.8, 3.7, amber, 5.6, 28, across);
  f.drum([285, -3, 0], 4.9, 3.1, steel, 4.83, 28, across);
  f.drum([-281, 15, 0], 6.4, 6, coal, 6.1, 28, across);
  for (const end of sides) {
    const reach = end === 1 ? 0.844 : 0.114;
    for (let j = 0; j < 3; j++) {
      const u = reach + j * 0.014 * end;
      const points = Array.from({ length: 73 }, (_, k) => envelope(u, k / 72, 0.23));
      f.pipe(points, j === 0 ? 1.18 : 0.61, j === 0 ? petrol : steel, 6);
    }
  }
  for (const v of [0.083, 0.417, 0.583, 0.917]) {
    const points = Array.from({ length: 79 }, (_, k) => envelope(0.076 + 0.011 * k, v, 0.18));
    f.pipe(points, 1.01, petrol);
  }
  for (let j = 0; j < 3; j++) {
    const v = 0.499 + j * 0.011;
    f.pipe(
      Array.from({ length: 56 }, (_, i) => envelope(0.213 + i * 0.0103, v, 0.63)),
      1.29,
      j === 1 ? ivory : vermilion,
    );
  }
  return f.finish();
}

export function aerostat(yard: Landing) {
  yard.add(surface(118, 88, envelope, ivory), undefined, 2000);
  yard.add(frame());
}
