import { type Color, lathe, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ash,
  black,
  chalk,
  cold,
  Draft,
  half,
  iron,
  ochre,
  pulse,
  red,
  sides,
  tau,
  teal,
  warning,
  zinc,
} from "./draft.ts";
import { sign } from "./sign.ts";
import type { Yard } from "./yard.ts";

const radial = (a: number, r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
function annulus(d: Draft, outer: number, inner: number, y: number, h: number, coat: Color) {
  d.add(
    lathe(
      [
        [outer, y - h],
        [outer, y - 0.073],
        [outer - 0.143, y],
        [inner + 0.143, y],
        [inner, y - 0.073],
        [inner, y - h],
      ],
      96,
    ),
    coat,
  );
}
function collar() {
  const d = new Draft();
  d.drum([0, 0, 0], 18.31, 0.143, [0.037, 0.049, 0.057, 7 / 16], 80);
  annulus(d, 71.1, 18.8, 0.72, 1.35, ash);
  annulus(d, 64.24, 22.37, 0.92, 0.49, iron);
  annulus(d, 32.5, 22.09, 1.28, 0.91, red);
  annulus(d, 24.73, 17.93, 1.82, 2.11, black);
  annulus(d, 23.41, 20.18, 2.21, 0.76, zinc);
  annulus(d, 61.86, 55.69, 1.17, 0.49, ochre);
  annulus(d, 70.94, 65.39, 1.53, 1.14, teal);
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24;
    d.block(radial(a, 27.9, 1.41), [3.27, 0.59, 8.26], i % 3 === 0 ? chalk : ash, [0, a, 0]);
    d.block(radial(a, 66.74, 1.96), [12.53, 1.13, 6.26], i % 3 === 0 ? red : iron, [0, a, 0]);
    if (i % 6 === 0) {
      d.add(sign("CORE", 5.13, chalk), [1, 1, 1], radial(a, 43.27, 0.963), [-half, a, 0]);
      d.block(radial(a, 49.41, 1.02), [20.52, 0.16, 0.47], ochre, [0, a, 0]);
    } else {
      d.block(radial(a, 43.71, 0.973), [0.273, 0.197, 19.33], ash, [0, a, 0]);
      d.block(radial(a, 53.36, 1.098), [2.41, 0.26, 5.61], chalk, [0, a, 0]);
    }
  }
  return d.mesh();
}
function station() {
  const d = new Draft();
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * tau) / 8;
    const rotation: Vec3 = [0, a, 0];
    d.block(radial(a, 67.32, 2.86), [15.86, 4.64, 13.56], ash, rotation);
    d.block(radial(a, 67.72, 4.96), [11.42, 2.56, 12.28], red, rotation);
    d.block(radial(a, 67.77, 6.23), [8.99, 0.67, 9.96], warning, rotation);
    d.drum(radial(a, 67.59, 7.21), 4.62, 1.69, iron);
    d.drum(radial(a, 67.59, 8.3), 3.65, 1.12, black);
    d.block(radial(a, 68.03, 11.27), [5.82, 5.16, 4.52], chalk, rotation);
    d.block(radial(a, 65.53, 11.27), [4.36, 2.63, 0.94], ash, rotation);
    d.block(radial(a, 64.77, 11.27), [3.46, 1.36, 0.62], cold, rotation);
    d.block(radial(a, 67.82, 14.07), [6.84, 0.77, 5.62], iron, rotation);
    for (const e of sides) {
      d.block(radial(a + e * 0.083, 68.37, 6.14), [1.24, 2.73, 6.47], iron, [0, a, 0]);
      d.block(radial(a + e * 0.083, 68.37, 7.66), [1.29, 0.55, 2.07], amber, [0, a, 0]);
    }
  }
  for (let i = 0; i < 96; i++) {
    const a = (tau * i) / 96;
    d.drum(radial(a, 21.67, 2.39), 0.414, 0.44, ash, 6);
    d.block(radial(a, 58.47, 1.27), [0.471, 0.31, i % 4 ? 2.46 : 4.37], ash, [0, a, 0]);
  }
  return d.mesh();
}
function indexLights() {
  const d = new Draft();
  annulus(d, 19.87, 18.44, 2.13, 0.78, pulse);
  annulus(d, 57.63, 56.39, 1.56, 0.56, pulse);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    d.block(radial(a, 31.97, 1.71), [3.11, 0.61, 1.36], pulse, [0, a, 0]);
    d.block(radial(a, 64.1, 2.56), [8.49, 0.54, 1.42], pulse, [0, a, 0]);
  }
  return d.mesh();
}
export function survey(yard: Yard) {
  const model = transform(yard.ground(0, 0));
  const lamps = { model, emissive: 0 };
  yard.add(collar(), [{ model }]);
  yard.add(station(), [{ model }], { range: 2830 });
  yard.add(indexLights(), [lamps], { dynamic: true, shadow: false });
  return (time: number, active: number) => {
    lamps.emissive = active * (0.91 + 0.09 * Math.cos(time * 4.8));
  };
}
