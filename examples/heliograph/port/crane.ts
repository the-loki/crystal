import type { Color } from "@crystal/geometry";
import { merge } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  axial,
  coal,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  ramp,
  steel,
} from "../solar/frame.ts";
import { cargoHeight, container, exportMarks } from "./freight.ts";
import { mount, type Port, portSite, signs } from "./site.ts";

export const gantry = [46.41, -47.5] as const;
const red: Color = [1, 0.038, 0.009, 0.1];
const ochre: Color = [0.878, 0.329, 0.017, 0.9];

function structure() {
  const d = new Frame();
  for (const s of signs) {
    const x = s * 15.58;
    d.block([x, 0.115, 0], [1.922, 0.311, 37.168], coal);
    d.block([x, 0.269, 0], [0.414, 0.22, 36.677], steel);
    d.block([x, 1.092, 0], [1.744, 1.077, 19.157], orange);
    d.block([x, 2.089, 0], [1.627, 1.241, 18.07], ivory);
    d.block([x, 14.885, 0], [1.916, 1.431, 10.909], orange);
    d.block([x, 14.089, 0], [1.421, 0.234, 11.367], amber);
    for (const e of signs) {
      d.beam([x, 2, 8 * e], [x, 14.972, 2.922 * e], 1.253, 1.263, orange);
      d.beam([x, 2.36, 4.812 * e], [x, 14.97, 2.816 * e], 0.621, 0.861, iron);
      d.beam([x, 3.053, 8.119 * e], [x, 6.191, 4.22 * e], 0.478, 0.373, ivory);
      d.beam([x, 7.473, 4.214 * e], [x, 9.327, 5.122 * e], 0.393, 0.416, ivory);
      d.block([x, 15.381, e * 4.228], [2.329, 1.117, 1.888], iron);
      d.block([x, 16.967, e * 4.264], [1.254, 2.758, 1.067], ivory);
      d.block([x, 18.466, e * 4.235], [1.77, 0.692, 1.556], orange);
      d.drum([x, 18.983, e * 4.238], 0.166, 0.448, red, 0.166, 14);
    }
    d.block([2.053, 15.868, 3.147 * s], [43.822, 1.847, 1.291], orange);
    d.block([2.053, 14.947, 3.149 * s], [43.728, 0.147, 1.506], iron);
    d.block([2.053, 16.872, 3.347 * s], [44.036, 0.337, 1.673], ivory);
    d.block([2.137, 16.861, 3.113 * s], [43.527, 0.803, 0.592], steel);
    d.block([-7.049, 15.841, 3.832 * s], [10.467, 1.529, 0.173], coal);
    d.add(sign("R-14", 0.984, ivory), [-6.724, 15.842, 3.958 * s], [0, s < 0 ? Math.PI : 0, 0]);
  }
  d.block([20.451, 16.471, 0], [5.455, 2.585, 9.181], ivory, 0.148);
  d.block([20.531, 16.775, 0], [5.493, 1.244, 9.269], glass, 0.114);
  d.block([20.469, 18.026, 0], [5.971, 0.472, 9.875], orange, 0.126);
  d.block([-19.249, 15.865, 0], [1.13, 1.771, 7.53], iron);
  return d.finish();
}
function ladders() {
  const d = new Frame();
  for (const s of signs) {
    const x = s * 15.58;
    for (const h of [17.467, 17.973]) d.block([2.211, h, s * 3.914], [43.851, 0.066, 0.065], steel);
    for (let i = 0; i < 26; i++)
      d.block([-19.32 + i * 1.694, 17.49, s * 3.929], [0.061, 1.179, 0.067], iron);
    for (const z of [-8.22, -6.66, -5.196, 5.196, 6.66, 8.22]) {
      d.drum([x, 0.729, z], 0.52, 1.742, iron, 0.512, 13, [0, 0, Math.PI / 2]);
      d.drum([x, 0.729, z], 0.32, 1.947, steel, 0.316, 12, [0, 0, Math.PI / 2]);
    }
    for (const e of signs)
      d.beam([x - 0.432, 2.11, 9.268 * e], [x - 0.432, 14.42, 4.56 * e], 0.074, 0.071, steel);
    d.block([x + 0.589, 2.637, 0], [1.282, 0.429, 10.717], iron);
    for (let k = 0; k < 6; k++)
      d.block(
        [-11.884 + k * 0.369, 15.781, s * 3.946],
        [0.167, 1.383, 0.079],
        ivory,
        0,
        [0, 0, -0.376],
      );
  }
  return d.finish();
}
function elevator() {
  const d = new Frame();
  d.block([0, 0.32, 0], [4.769, 0.718, 5.068], coal, 0.106);
  d.block([0, 0.816, 0], [4.245, 0.519, 4.959], ivory, 0.087);
  for (const s of signs) {
    d.block([0, 0.043, s * 2.319], [4.451, 1.183, 0.49], ochre, 0.092);
    d.block([0, -0.51, s * 2.322], [2.849, 0.14, 0.727], frost);
    d.block([0, 1.569, s * 2.492], [3.486, 2.107, 0.393], steel);
    d.block([0, 2.393, s * 3.013], [4.715, 0.503, 1.731], coal);
    d.drum([0, 0.212, s * 0.768], 0.686, 1.498, steel, 0.686, 24, axial);
    for (const e of signs) d.block([e * 1.992, -0.189, s * 2.386], [0.427, 0.409, 0.511], amber);
  }
  return d.finish();
}
function lines() {
  const d = new Frame();
  for (const s of signs)
    for (const k of signs) {
      d.block([s * 0.901, 0.5, k * 2.265], [0.041, 1, 0.043], iron);
      d.block([s * 1.072, 0.5, k * 2.265], [0.041, 1, 0.043], iron);
    }
  return d.finish();
}
function bars() {
  const d = new Frame();
  d.block([0, 0.281, 0], [1.818, 0.37, 5.169], ochre, 0.046);
  for (const s of signs) {
    d.block([0, 0.225, 2.41 * s], [2.451, 0.548, 1.172], ochre, 0.078);
    d.block([0, 0.264, 2.964 * s], [2.241, 0.311, 0.146], coal);
    d.block([0, 0.286, 3.038 * s], [1.109, 0.127, 0.098], amber);
    d.block([s * 1.066, 0.282, 0], [0.294, 0.349, 4.921], steel);
  }
  return d.finish();
}
export function crane(port: Port) {
  const [x, z] = gantry;
  const base = [mount(x, 0, z)];
  port.add(structure(), base);
  port.add(ladders(), base, { range: 624 });
  const carriage = mount(x, 14.517, z),
    box = mount(x, 0, z),
    spreader = mount(x, 0, z),
    line = mount(x, 0, z);
  const moving = { moving: true, range: 2710 };
  port.add(elevator(), [carriage], moving);
  port.add(lines(), [line], moving);
  port.add(bars(), [spreader], moving);
  port.add(merge([{ mesh: container() }, { mesh: exportMarks() }]), [box], {
    ...moving,
    variant: 1604,
  });
  return (time: number) => {
    const phase = 24 - Math.abs((((time % 48) + 48) % 48) - 24);
    const travel = ramp(phase, 6, 18),
      up = ramp(Math.min(phase, 24 - phase), 0, 6);
    const px = portSite[0] + x - 9.691 + 19.382 * travel;
    const py = portSite[1] - 0.127 + 7.328 * up;
    for (const item of [carriage, box, spreader, line]) item.model[12] = px;
    box.model[13] = py;
    spreader.model[13] = py + cargoHeight;
    line.model[13] = spreader.model[13] + 0.548;
    line.model[5] = carriage.model[13] - line.model[13];
  };
}
