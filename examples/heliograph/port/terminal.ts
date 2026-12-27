import type { Color, Vec3 } from "@crystal/geometry";
import { amber, coal, Frame, iron, ivory, orange, steel, windowpane } from "../solar/frame.ts";
import { signs } from "./site.ts";

const ochre: Color = [0.932, 0.44, 0.052, 0.9];
const enamel: Color = [0.164, 0.279, 0.302, 0.9];
const warm: Color = [0.834, 0.689, 0.416, 0.5];

function boarding(d: Frame) {
  d.block([0, 3.902, 11.379], [6.736, 0.652, 1.624], iron, 0.078);
  d.block([0, 3.951, 12.148], [6.58, 0.273, 0.169], enamel);
  d.block([0, 0.073, 11.921], [6.872, 0.161, 0.447], steel, 0.034);
  d.block([0, -0.049, 12.22], [6.919, 0.244, 0.382], iron, 0.048);
  for (const s of signs) {
    d.block([3.255 * s, 2.032, 11.175], [0.374, 3.841, 1.122], ivory, 0.088);
    d.block([3.226 * s, 2.094, 11.728], [0.238, 3.658, 0.237], iron, 0.042);
    d.block([3.202 * s, 1.937, 11.872], [0.151, 1.28, 0.221], steel, 0.03);
    d.block([3.148 * s, 2.126, 11.995], [0.067, 0.233, 0.039], amber);
    d.block([s * 1.605, 3.542, 11.679], [1.876, 0.102, 0.096], warm);
    d.block([s * 1.468, 1.881, 11.036], [2.774, 3.226, 0.132], enamel, 0.042);
    d.block([s * 1.469, 2.564, 11.086], [2.548, 1.163, 0.139], coal, 0.041);
    d.block([s * 1.468, 2.565, 11.147], [2.37, 1.001, 0.097], windowpane, 0.048);
    d.block([s * 1.476, 1.714, 11.143], [2.714, 0.129, 0.117], orange);
    d.block([s * 1.467, 0.428, 11.135], [2.722, 0.297, 0.159], iron);
    d.block([s * 0.313, 1.475, 11.195], [0.054, 0.841, 0.078], ivory);
    for (let i = 0; i < 4; i++)
      d.block([s * (0.642 + i * 0.478), 0.912, 11.088], [0.066, 0.622, 0.074], steel);
    d.block([s * 3.785, 0.339, 11.518], [0.363, 0.923, 0.427], iron, 0.061);
    d.block([s * 3.786, 0.761, 11.514], [0.337, 0.327, 0.344], ochre, 0.054);
    d.block([s * 3.788, 0.979, 11.528], [0.283, 0.174, 0.295], coal, 0.052);
    d.beam([3.7 * s, 0.966, 11.568], [3.32 * s, 2.764, 10.476], 0.107, 0.128, steel);
  }
}

function parapet(d: Frame) {
  const corners = [
    [-10.19, 10.505],
    [10.19, 10.505],
    [13.291, 7.412],
    [13.291, -7.412],
    [10.19, -10.505],
    [-10.19, -10.505],
    [-13.291, -7.412],
    [-13.291, 7.412],
  ];
  for (const y of [6.192, 6.722]) {
    const rail: Vec3[] = corners.map(([x, z]) => [x, y, z]);
    d.pipe([...rail, rail[0]], y < 6.5 ? 0.031 : 0.046, y < 6.5 ? steel : ochre);
  }
  for (const [i, [x, z]] of corners.entries()) {
    const [u, v] = corners[(i + 1) % corners.length];
    const bays = Math.ceil(Math.hypot(u - x, v - z) / 1.998);
    for (let j = 0; j < bays; j++) {
      const dx = x + ((u - x) * j) / bays,
        dz = z + ((v - z) * j) / bays;
      d.block([dx, 6.124, dz], [0.079, 1.217, 0.083], iron);
      d.block([dx, 5.681, dz], [0.174, 0.189, 0.185], steel);
      if (j === 0) {
        d.block([dx, 6.726, dz], [0.245, 0.137, 0.241], coal);
        d.drum([dx, 6.854, dz], 0.084, 0.174, amber, 0.061, 10);
      }
    }
  }
}

function shading(d: Frame) {
  d.hull(
    [
      [4.764, 0, 0, 14.064, 11.224],
      [4.897, 0, 0, 14.141, 11.303],
    ],
    iron,
  );
  d.hull(
    [
      [5.194, 0, 0, 14.122, 11.235],
      [5.348, 0, 0, 14.166, 11.309],
    ],
    enamel,
  );
  for (const s of signs) {
    d.block([s * 12.859, 3.781, -0.062], [0.537, 0.287, 14.298], iron);
    d.block([s * 13.109, 3.681, -0.033], [0.261, 0.118, 14.182], enamel);
    d.block([s * 13.223, 1.42, -0.021], [0.597, 0.255, 14.528], iron);
    d.block([s * 13.541, 1.423, -0.026], [0.127, 0.124, 14.378], orange);
    for (let j = 0; j < 4; j++) {
      const z = -4.846 + j * 3.166;
      for (let k = 0; k < 3; k++) {
        d.block([s * (12.851 + k * 0.172), 3.207 + k * 0.127, z], [0.344, 0.061, 2.947], steel, 0, [
          0,
          0,
          s * 0.296,
        ]);
      }
      d.block([s * 13.094, 1.133, z], [0.683, 0.389, 2.347], enamel);
      for (let k = 0; k < 3; k++)
        d.block([s * 13.446, 1.017 + k * 0.113, z], [0.069, 0.052, 2.207], coal);
      d.block([s * 13.454, 4.576, z], [0.196, 0.083, 1.775], warm);
    }
    for (let j = 0; j < 2; j++) {
      const x = s * (4.881 + j * 2.882);
      d.block([x, 3.791, 10.027], [2.863, 0.246, 0.619], iron);
      d.block([x, 1.421, 10.288], [2.844, 0.182, 0.309], enamel);
      d.block([x, 2.507, 10.206], [0.136, 2.04, 0.314], steel);
      d.block([x, 3.266, 10.338], [2.832, 0.084, 0.152], coal);
    }
  }
}

function ventilation(d: Frame) {
  for (const s of signs) {
    d.block([-1, 7.97, 7.435 * s + 0.45], [15.416, 0.116, 1.282], steel);
    for (let j = 0; j < 3; j++) {
      d.block([-1, 7.386 - j * 0.248, 7.031 * s + 0.45], [14.991, 0.078, 0.557], iron, 0, [
        s * 0.427,
        0,
        0,
      ]);
    }
    for (let j = 0; j < 4; j++) {
      const z = (j - 1.5) * 2.001 + 0.45;
      d.block([s * 9.346 - 1, 6.965, z], [0.444, 2.709, 0.096], iron);
      d.block([s * 9.595 - 1, 7.956, z], [0.778, 0.205, 0.212], ivory);
      d.block([s * 9.927 - 1, 7.82, z], [0.141, 0.112, 0.177], warm);
    }
    d.block([s * 9.44 - 1, 7.727, 0.45], [0.646, 0.113, 7.17], steel);
    d.block([s * 9.632 - 1, 7.357, 0.45], [0.371, 0.071, 6.738], iron);
    for (const x of [5.41, 9.843])
      d.pipe(
        [
          [x, 6.047, s * 7.82],
          [x, 6.047, s * 8.844],
          [x - 0.331, 5.821, s * 9.11],
          [x - 1.24, 5.821, s * 9.11],
          [x - 1.328, 5.821, s * 6.44],
        ],
        0.094,
        steel,
        9,
      );
  }
}
export function terminal() {
  const d = new Frame();
  boarding(d);
  shading(d);
  parapet(d);
  ventilation(d);
  return d.finish();
}
