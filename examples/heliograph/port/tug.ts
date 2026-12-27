import { type Color, lathe, transform } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { sign } from "../quarry/sign.ts";
import {
  across,
  amber,
  coal,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  steel,
  tau,
} from "../solar/frame.ts";
import { mount, type Port, portSite, signs } from "./site.ts";

const blaze: Color = [1, 0.046, 0.003, 0.1];
const mustard: Color = [0.953, 0.458, 0.024, 0.9];
const rubber: Color = [0.013, 0.016, 0.019, 0.3];
const height = 0.412;
const skin: Color = [0.838, 0.82, 0.74, 0.9];
function frame() {
  const d = new Frame();
  d.hull(
    [
      [0.274, 0, 0, 0.849, 1.712],
      [0.52, 0, 0, 1.011, 2.017],
      [0.64, 0, 0, 1.023, 2.109],
    ],
    iron,
  );
  d.block([0, 0.754, 0.026], [1.62, 0.638, 3.84], steel, 0.081);
  d.block([0, 0.875, 0], [2.101, 0.344, 4.152], mustard, 0.086);
  d.hull(
    [
      [1.013, 0, 0, 0.946, 1.95],
      [1.278, 0, 0.054, 0.963, 1.876],
    ],
    coal,
  );
  d.hull(
    [
      [1.102, 0, 0.883, 0.927, 0.869],
      [1.291, 0, 0.861, 1.034, 0.921],
    ],
    skin,
  );
  d.hull(
    [
      [1.286, 0, 0.836, 0.973, 0.884],
      [1.96, 0, 0.75, 0.848, 0.766],
    ],
    glass,
    0.382,
  );
  d.hull(
    [
      [1.933, 0, 0.78, 0.881, 0.817],
      [2.047, 0, 0.732, 0.973, 0.853],
      [2.12, 0, 0.744, 0.83, 0.679],
    ],
    ivory,
    0.398,
  );
  d.block([0, 1.341, -0.853], [1.816, 0.329, 1.665], skin, 0.089);
  d.block([0, 1.487, -0.799], [1.546, 0.084, 1.413], iron, 0.034);
  for (const s of signs) {
    d.block([s * 0.851, 1.586, 0.657], [0.173, 0.808, 0.111], iron, 0.043);
    d.beam([s * 0.625, 1.23, 1.722], [s * 0.557, 2.044, 1.516], 0.075, 0.085, iron);
    d.block([s * 0.484, 1.259, 1.715], [0.821, 0.077, 0.084], mustard);
    d.block([s * 0.72, 0.892, 2.061], [0.478, 0.333, 0.171], coal, 0.046);
    d.block([s * 0.721, 0.914, 2.157], [0.39, 0.183, 0.047], frost, 0.018);
    d.block([s * 0.727, 0.798, -2.088], [0.426, 0.295, 0.17], iron, 0.058);
    d.block([s * 0.722, 0.821, -2.167], [0.321, 0.134, 0.061], blaze, 0.018);
    d.block([s * 1.027, 0.581, 0], [0.187, 0.406, 1.461], iron, 0.041);
    d.block([s * 1.039, 0.467, 0], [0.27, 0.077, 1.403], steel, 0.025);
    d.block([s * 0.618, 2.109, 0.56], [0.179, 0.112, 0.47], iron, 0.031);
    d.drum([s * 0.621, 2.234, 0.658], 0.082, 0.169, amber, 0.077, 14);
  }
  d.block([0, 0.721, 2.026], [0.852, 0.476, 0.281], iron, 0.049);
  d.block([0, 0.768, 2.174], [0.692, 0.264, 0.042], coal);
  d.block([0, 0.748, -2.111], [0.631, 0.459, 0.228], iron, 0.069);
  d.block([0, 0.617, -2.289], [0.437, 0.224, 0.254], steel, 0.047);
  return d.finish();
}
function grilles() {
  const d = new Frame();
  for (const s of signs) {
    for (let j = 0; j < 12; j++) {
      d.block([s * 0.376, 1.552, -1.396 + j * 0.107], [0.608, 0.053, 0.051], steel);
      if (j % 2 === 0)
        d.block(
          [s * 1.113, 0.667, -0.542 + j * 0.094],
          [0.054, 0.149, 0.059],
          mustard,
          0,
          [-0.367, 0, 0],
        );
    }
    for (const e of signs) {
      d.block([s * 1.047, 0.829, e * 1.261], [0.173, 0.139, 0.992], coal, 0.036);
      d.block([s * 1.046, 0.912, e * 1.261], [0.164, 0.061, 0.922], orange, 0.024);
    }
    d.block([s * 0.871, 1.521, -0.034], [0.237, 0.471, 0.256], coal, 0.042);
    d.block([s * 0.977, 1.179, -0.899], [0.154, 0.321, 1.153], iron, 0.034);
    d.add(sign("T-2", 0.206, ivory), [s * 1.072, 1.186, -0.893], [0, (s * Math.PI) / 2, 0]);
    d.block([s * 0.31, 1.241, -1.699], [0.071, 0.327, 0.111], iron);
    d.pipe(
      [
        [s * 0.716, 1.388, -1.451],
        [s * 0.882, 1.787, -1.523],
        [s * 0.873, 1.837, -0.142],
        [s * 0.794, 1.412, -0.133],
      ],
      0.029,
      steel,
    );
    d.block([s * 0.628, 1.571, 1.499], [0.231, 0.083, 0.268], iron, 0.026);
  }
  for (let j = 0; j < 4; j++) d.block([0, 0.681 + j * 0.064, 2.21], [0.671, 0.021, 0.061], steel);
  d.drum([0, 2.083, 0.641], 0.197, 0.156, iron, 0.159, 14);
  d.drum([0, 2.164, 0.641], 0.143, 0.139, glass, 0.143, 14);
  d.drum([0, 2.24, 0.641], 0.138, 0.044, steel, 0.127, 14);
  d.drum([-0.309, 2.319, 0.302], 0.015, 0.513, iron, 0.007, 8);
  return d.finish();
}
function axle() {
  const d = new Frame();
  const tire = lathe(
    [
      [0.224, -0.18],
      [0.274, -0.185],
      [0.363, -0.167],
      [0.404, -0.117],
      [height, -0.067],
      [height, 0.067],
      [0.399, 0.126],
      [0.336, 0.177],
      [0.217, 0.171],
    ],
    24,
    rubber,
  );
  for (const s of signs) {
    const x = 0.983 * s;
    d.add(tire, [x, 0, 0], across);
    d.drum([x, 0, 0], 0.236, 0.319, steel, 0.236, 24, across);
    d.drum([x + s * 0.135, 0, 0], 0.196, 0.173, iron, 0.194, 17, across);
    d.drum([x + s * 0.19, 0, 0], 0.136, 0.087, mustard, 0.136, 14, across);
    for (let n = 0; n < 6; n++) {
      const a = (tau * n) / 6;
      d.drum(
        [x + s * 0.23, 0.094 * Math.cos(a), 0.094 * Math.sin(a)],
        0.019,
        0.043,
        steel,
        0.019,
        6,
        across,
      );
    }
    for (let n = 0; n < 27; n++) {
      const a = (tau * n) / 27;
      d.block([x, 0.404 * Math.cos(a), 0.404 * Math.sin(a)], [0.215, 0.021, 0.043], rubber, 0, [
        a,
        0,
        0,
      ]);
    }
  }
  return d.finish();
}
export function drivers(port: Port) {
  const cars = signs.map(() => mount(0, 0, 0));
  const tyres = signs.flatMap(() => signs.map(() => mount(0, 0, 0)));
  const body = frame(),
    glasswork = grilles(),
    wheels = axle();
  port.add(body, cars, { range: 1140, moving: true, variant: 1605 });
  port.add(
    glasswork,
    cars.map(({ model }) => ({ model })),
    { moving: true, range: 213, variant: 1605 },
  );
  port.add(wheels, tyres, { moving: true, range: 343, variant: 1605 });
  const parent = transform(portSite);
  return (time: number) => {
    const phase = 30 - Math.abs((((time % 60) + 60) % 60) - 30);
    const t = Math.min(26, Math.max(0, phase - 2));
    const metres = 3.358 * (t < 1 ? 0.5 * t * t : t > 25 ? 25 - 0.5 * (26 - t) ** 2 : t - 0.5);
    for (const [i, s] of signs.entries()) {
      const car = cars[i].model;
      joint(
        car,
        parent,
        1,
        s === 1 ? 0 : Math.PI,
        19.172 * s,
        -0.127,
        -23.424 + s * (metres - 41.975),
      );
      for (const [j, end] of signs.entries())
        joint(tyres[i * 2 + j].model, car, 0, metres / height, 0, height, 1.257 * end);
    }
  };
}
