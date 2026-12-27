import { transform } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import {
  across,
  amber,
  axial,
  coal,
  Frame,
  frost,
  iron,
  ivory,
  orange,
  ramp,
  steel,
} from "../solar/frame.ts";
import { local, mount, type Port, signs } from "./site.ts";

const reach = 1.482,
  length = 1.748;
const z = 1.716;
function guides() {
  const d = new Frame();
  d.block([0, -0.027, 0], [4.984, 0.127, 1.842], iron, 0.047);
  d.block([0, 0.031, 0], [4.811, 0.026, 1.361], coal);
  for (const s of signs) {
    d.block([0, 0.059, 0.846 * s], [4.46, 0.103, 0.077], steel);
    d.block([0, 0.049, 0.573 * s], [4.74, 0.071, 0.147], steel);
    for (const e of signs) {
      d.block([2.314 * e, 0.041, 0.81 * s], [0.187, 0.153, 0.154], orange, 0.029);
      d.block([1.47 * e, 0.047, 0.735 * s], [1.09, 0.039, 0.041], amber);
    }
  }
  for (let i = 0; i < 34; i++) d.block([i * 0.139 - 2.31, 0.049, 0], [0.063, 0.028, 0.921], iron);
  return d.finish();
}
function slide() {
  const d = new Frame();
  d.hull(
    [
      [0.069, 0, 0, 0.883, 0.718],
      [0.216, 0, 0, 0.869, 0.727],
      [0.521, 0, 0, 0.738, 0.662],
    ],
    iron,
  );
  d.hull(
    [
      [0.474, -0.045, 0, 0.712, 0.69],
      [0.681, 0, 0, 0.618, 0.671],
    ],
    orange,
  );
  d.block([-0.067, 0.677, 0], [0.843, 0.18, 0.743], coal, 0.048);
  for (const s of signs) {
    d.block([0, 0.777, s * 0.494], [0.744, 0.52, 0.231], ivory, 0.103);
    d.drum([0, 0.816, s * 0.548], 0.235, 0.237, iron, 0.218, 22, axial);
    d.drum([0, 0.816, s * 0.672], 0.167, 0.038, steel, 0.144, 18, axial);
    d.drum([0, 0.816, s * 0.704], 0.068, 0.036, coal, 0.068, 6, axial);
    d.block([0.401, 0.298, s * 0.722], [0.357, 0.133, 0.072], amber, 0.018);
    for (let k = 0; k < 5; k++)
      d.block(
        [-0.652 + k * 0.129, 0.275, s * 0.728],
        [0.064, 0.151, 0.066],
        coal,
        0,
        [0, 0, -0.326],
      );
  }
  return d.finish();
}
function upper() {
  const d = new Frame();
  d.block([0.741, 0, 0], [1.366, 0.268, 0.401], iron, 0.097);
  d.drum([0, 0, 0], 0.298, 0.733, coal, 0.298, 24, axial);
  d.drum([reach, 0, 0], 0.249, 0.491, steel, 0.249, 24, axial);
  for (const s of signs) {
    d.drum([reach, 0, s * 0.327], 0.263, 0.18, orange, 0.263, 24, axial);
    d.drum([reach, 0, s * 0.425], 0.186, 0.043, iron, 0.186, 21, axial);
    d.drum([reach, 0, s * 0.454], 0.077, 0.041, steel, 0.077, 6, axial);
    d.block([0.742, 0, s * 0.279], [1.48, 0.339, 0.139], orange, 0.061);
    d.block([0.742, 0, s * 0.346], [0.769, 0.235, 0.076], ivory, 0.034);
    d.block([0.611, 0, s * 0.388], [0.386, 0.049, 0.018], iron);
    d.pipe(
      [
        [0.04, -0.106, s * 0.171],
        [0.216, -0.354, s * 0.171],
        [1.096, -0.336, s * 0.171],
        [1.42, -0.136, s * 0.171],
      ],
      0.069,
      steel,
      10,
    );
    d.pipe(
      [
        [0.266, -0.351, s * 0.171],
        [0.88, -0.337, s * 0.171],
      ],
      0.089,
      coal,
      10,
    );
    d.pipe(
      [
        [0.155, 0.107, s * 0.144],
        [0.343, 0.296, s * 0.17],
        [0.661, 0.327, s * 0.16],
        [1.188, 0.31, s * 0.15],
        [1.365, 0.139, s * 0.139],
      ],
      0.046,
      s > 0 ? coal : amber,
    );
  }
  return d.finish();
}
function fore() {
  const d = new Frame();
  d.block([0.843, 0, 0], [1.616, 0.279, 0.345], ivory, 0.077);
  d.block([1.289, 0, 0], [0.509, 0.315, 0.394], orange, 0.048);
  d.block([0.611, 0.139, 0], [0.834, 0.091, 0.18], iron, 0.041);
  d.drum([length, 0, 0], 0.198, 0.455, iron, 0.198, 18, axial);
  for (const s of signs) {
    d.drum([length, 0, 0.229 * s], 0.139, 0.097, ivory, 0.139, 21, axial);
    d.drum([length, 0, 0.288 * s], 0.063, 0.039, coal, 0.063, 6, axial);
    d.pipe(
      [
        [0.127, -0.061, s * 0.074],
        [0.367, -0.248, s * 0.081],
        [1.239, -0.224, s * 0.078],
        [1.658, -0.085, s * 0.112],
      ],
      0.044,
      iron,
    );
    for (let i = 0; i < 5; i++)
      d.block([1.112 + i * 0.087, 0, 0.197 * s], [0.043, 0.191, 0.025], iron, 0, [0, 0, -0.37]);
  }
  return d.finish();
}
function receiver() {
  const d = new Frame();
  d.block([0.111, 0, 0], [0.319, 0.367, 0.333], coal, 0.068);
  d.drum([0.277, 0, 0], 0.208, 0.077, orange, 0.208, 24, across);
  d.drum([0.351, 0, 0], 0.178, 0.137, steel, 0.157, 22, across);
  d.drum([0.429, 0, 0], 0.142, 0.065, iron, 0.142, 21, across);
  d.drum([0.467, 0, 0], 0.107, 0.025, frost, 0.107, 21, across);
  for (const s of signs) {
    d.block([0.189, s * 0.184, 0], [0.36, 0.041, 0.29], steel);
    d.block([0.197, s * 0.206, 0.068], [0.117, 0.034, 0.119], amber);
  }
  return d.finish();
}
export function service(port: Port) {
  const makePair = () => signs.map(() => mount(0, 0, 0));
  const bases = makePair(),
    elbows = makePair(),
    hands = makePair(),
    tips = makePair();
  const pivots = signs.map((s) => transform(local(0, 0, z), [0, s < 0 ? 0 : Math.PI, 0]));
  port.add(
    guides(),
    signs.map((s) => mount(s * 10.612, 0, z)),
    { range: 378, shadow: false },
  );
  const moving = { range: 492, moving: true };
  port.add(slide(), bases, moving);
  port.add(upper(), elbows, moving);
  port.add(fore(), hands, moving);
  port.add(receiver(), tips, moving);
  return (distance: number, throttle: number) => {
    const folded = Math.max(ramp(distance, 2.04, 4.149), ramp(throttle, 0.018, 0.387));
    const a = 1.06 + 1.355 * folded,
      b = -0.036 - 0.461 * folded;
    for (let i = 0; i < 2; i++) {
      joint(bases[i].model, pivots[i], 2, 0, -9.761 - 2.123 * folded);
      joint(elbows[i].model, bases[i].model, 2, a, 0, 0.816);
      joint(hands[i].model, elbows[i].model, 2, b - a, reach);
      joint(tips[i].model, hands[i].model, 2, -b, length);
    }
  };
}
