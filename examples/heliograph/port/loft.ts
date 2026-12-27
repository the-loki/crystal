import type { Color } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import {
  across,
  amber,
  coal,
  Frame,
  frost,
  iron,
  ivory,
  orange,
  ramp,
  steel,
  windowpane,
} from "../solar/frame.ts";
import { mount, type Port, portSite, signs } from "./site.ts";

export const liftSeat = [-16.346, 48.426] as const;
export const safety: Color = [0.981, 0.438, 0.046, 0.9];
const tint: Color = [0.058, 0.188, 0.222, 0.9];

function walk(d: Frame, x: number) {
  for (let i = 0; i < 23; i++) {
    const z = 36.68 + i * 1.575;
    if (x < 0 && z > 44 && z < 51.21) continue;
    d.block([x, 6.566, z], [0.074, 1.179, 0.062], safety);
    for (const h of [6.409, 7.119]) d.block([x, h, z + 0.785], [0.052, 0.063, 1.533], safety);
    if (i % 4 === 2) d.block([x, 5.877, z], [0.136, 0.122, 1.254], frost);
  }
}
function galleries() {
  const d = new Frame();
  for (const s of signs) {
    d.block([s * 22.685, 3.018, 54], [4.784, 6.193, 37.615], iron, 0.076);
    d.block([s * 21.31, 5.827, 54], [5.92, 0.461, 37.02], steel);
    d.block([s * 18.477, 5.857, 54], [0.362, 0.538, 36.991], orange);
    d.block([s * 21.16, 7.583, 54], [1.831, 3.221, 36.68], windowpane);
    d.block([s * 20.84, 9.236, 54], [2.689, 0.241, 37.838], steel);
    d.block([s * 20.261, 8.68, 54], [0.131, 0.155, 36.703], iron);
    walk(d, 18.49 * s);
    for (let i = 0; i < 12; i++) {
      const z = 37.112 + i * 3.072;
      d.block([20.25 * s, 7.519, z], [0.337, 3.424, 0.135], iron);
      d.block([20.049 * s, 8.747, z + 1.47], [0.12, 0.073, 1.94], amber);
    }
    for (let i = 0; i < 5; i++) {
      const z = 40.571 + 6.53 * i;
      d.block([20.256 * s, 2.104, z], [0.288, 4.456, 5.517], tint);
      d.block([20.099 * s, 2.072, z], [0.187, 3.923, 4.621], steel);
      d.block([19.998 * s, 1.997, z], [0.125, 3.746, 0.067], iron);
      d.block([19.97 * s, 2.879, z], [0.155, 0.488, 4.46], windowpane);
      d.block([19.967 * s, 4.287, z], [0.752, 0.28, 5.031], coal);
      d.block([19.718 * s, 4.117, z], [0.197, 0.143, 4.657], frost);
      for (const e of signs)
        d.block([19.912 * s, 2.018, z + 2.314 * e], [0.381, 3.931, 0.138], orange);
      d.add(sign(`0${i + 1}`, 0.574, ivory), [20.187 * s, 4.938, z], [0, (-s * Math.PI) / 2, 0]);
    }
    for (let j = 0; j < 3; j++)
      d.block(
        [s * (19.633 - 0.199 * j), 10.361 + 0.342 * j, 54],
        [0.248, 0.267, 36.41],
        j === 0 ? orange : steel,
        0.057,
      );
  }
  return d.finish();
}
function liftCar() {
  const d = new Frame();
  d.block([0, 0.08, 0], [3.822, 0.372, 5.071], iron, 0.061);
  d.block([0, 0.287, 0], [3.701, 0.054, 4.82], steel);
  for (const s of signs) {
    d.block([0, 0.14, 2.466 * s], [3.85, 0.239, 0.194], safety);
    d.block([0, 1.479, 2.466 * s], [3.75, 0.081, 0.082], safety);
    for (const x of [-1.827, 0, 1.827])
      d.block([x, 0.885, 2.466 * s], [0.061, 1.253, 0.067], safety);
    d.block([0, 0.907, s * 2.466], [3.659, 0.052, 0.039], safety);
    d.block([-1.903, 0.167, 1.871 * s], [0.161, 1.386, 0.621], orange, 0.043);
    d.block([1.863, 0.327, s * 2.145], [0.121, 0.381, 0.342], amber);
  }
  d.block([1.821, 0.139, 0], [0.22, 0.225, 4.755], coal);
  for (let i = 0; i < 12; i++)
    d.block([1.948, 0.133, i * 0.371 - 2.07], [0.023, 0.19, 0.179], safety, 0, [0.413, 0, 0]);
  d.block([1.826, 1.472, 0], [0.088, 0.105, 4.882], safety);
  d.block([1.82, 0.893, 0], [0.041, 0.067, 4.825], safety);
  d.block([1.821, 0.911, 0], [0.122, 1.131, 0.062], safety);
  d.block([-0.442, 0.932, -1.17], [1.668, 1.223, 1.013], tint, 0.096);
  d.block([-0.442, 1.543, -1.17], [1.719, 0.135, 1.137], ivory, 0.046);
  d.block([0.405, 0.976, -1.17], [0.061, 0.443, 0.733], iron);
  d.block([0.442, 0.983, -1.17], [0.05, 0.23, 0.527], frost);
  d.drum([0.467, 1.141, 0.566], 0.481, 1.631, orange, 0.476, 24);
  for (const h of [0.469, 0.726, 1.632, 1.918])
    d.drum([0.467, h, 0.566], 0.507, 0.087, iron, 0.507, 24);
  return d.finish();
}
function liftFrame() {
  const d = new Frame();
  for (const s of signs) {
    d.block([-1.973, 4.46, 1.873 * s], [0.312, 9.048, 0.362], iron);
    d.block([-1.76, 4.56, 1.874 * s], [0.129, 8.877, 0.134], steel);
    d.block([-1.781, 8.529, 1.888 * s], [0.612, 0.74, 0.819], orange);
    d.drum([-1.704, 8.411, 1.881 * s], 0.291, 0.568, iron, 0.327, 17, across);
    d.block([-1.684, 8.986, 1.876 * s], [0.15, 0.211, 0.147], amber);
  }
  d.block([-1.978, 8.589, 0], [0.369, 0.361, 4.31], iron);
  d.block([0, -0.059, 0], [4.171, 0.224, 5.69], coal);
  return d.finish();
}
function ropes() {
  const d = new Frame();
  for (const s of signs) d.block([-1.475, 0.5, 1.878 * s], [0.041, 1, 0.047], steel);
  return d.finish();
}
export function loft(port: Port) {
  const [x, z] = liftSeat;
  const car = mount(x, 0, z),
    lines = mount(x, 0, z);
  port.add(galleries(), undefined, { range: 788 });
  port.add(liftFrame(), [mount(x, 0, z)], { range: 584 });
  port.add(liftCar(), [car], { moving: true, range: 617 });
  port.add(ropes(), [lines], { moving: true, range: 617 });
  return (cx: number, cy: number, cz: number, active: number) => {
    const dist = Math.hypot(cx - portSite[0], cy - portSite[1] - 5, cz - portSite[2] - 51);
    const t = Math.max(ramp(active), 1 - ramp(dist, 14, 43));
    const h = 0.056 + t * 5.722;
    car.model[13] = portSite[1] + h;
    lines.model[13] = portSite[1] + h + 0.199;
    lines.model[5] = 8.411 - h - 0.199;
  };
}
