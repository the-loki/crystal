import type { Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { axial, Frame } from "../solar/frame.ts";
import { alloy, basalt, carbon, gasket, housing, lacquer, porcelain, rim, sides } from "./case.ts";
import { stud } from "./hardware.ts";
import { mark } from "./placards.ts";
import type { Instruments } from "./state.ts";

function mount(f: Frame, assembly: Frame, side: number) {
  f.add(assembly.finish(), [side * 0.952, -0.284, -0.862], [-0.132, -side * 0.724, 0]);
}
function pivot(f: Frame) {
  f.drum([0, 0.012, 0.017], 0.061, 0.026, carbon, 0.061, 48, axial);
  f.drum([0, 0.012, 0.032], 0.055, 0.014, alloy, 0.052, 48, axial);
  f.drum([0, 0.012, 0.043], 0.047, 0.015, gasket, 0.047, 48, axial);
  f.drum([0, 0.012, 0.054], 0.041, 0.013, basalt, 0.04, 40, axial);
  f.drum([0, 0.012, 0.063], 0.034, 0.012, carbon, 0.029, 32, axial);
  for (let i = 0; i < 5; i++) {
    const t = (i - 2) * 0.86;
    const x = 0.048 * Math.sin(t),
      y = 0.012 + 0.048 * Math.cos(t);
    stud(f, x, y, 0.046, 0.0046);
  }
  f.drum([0, 0.012, 0.067], 0.024, 0.011, alloy, 0.02, 32, axial);
  stud(f, 0, 0.012, 0.074, 0.016);
}
function lever(f: Frame, side: number) {
  const handle = new Frame();
  handle.hull(
    [
      [-0.099, 0, 0.013, 0.013, 0.014],
      [-0.09, 0, 0.011, 0.022, 0.019],
      [-0.074, 0, 0.01, 0.022, 0.018],
      [-0.062, 0, 0.008, 0.016, 0.015],
      [-0.008, 0, 0, 0.021, 0.014],
      [0.002, 0, -0.006, 0.024, 0.012],
    ],
    lacquer,
    0.63,
  );
  handle.block([0, -0.078, 0.029], [0.031, 0.006, 0.006], porcelain);
  handle.block([0, -0.042, 0.021], [0.035, 0.016, 0.008], gasket, 0.002);
  handle.add(mark("LOCK", 0.008), [0, -0.042, 0.027]);
  for (const y of [-0.084, -0.09]) {
    handle.block([0, y, 0.031], [0.029, 0.0025, 0.005], basalt, 0.001);
  }
  f.add(handle.finish(), [0, -0.013, 0.059], [0, 0, -side * 0.315]);
}

const gearPanel: Vec3 = [0, 0.095, 0.045];

function annunciator(f: Frame) {
  const panel = new Frame();
  housing(panel, 0.053, 0.019, 0.057, 0.012, basalt, 0.005);
  rim(panel, 0.05, 0.016, 0.004, 0.009, 0.006, 0.008, alloy);
  for (let i = -1; i <= 1; i++) {
    panel.block([i * 0.026, 0, 0.003], [0.024, 0.016, 0.012], gasket, 0.003);
  }
  f.add(panel.finish(), gearPanel);
}

function head(side: number) {
  const f = new Frame();
  housing(f, 0.087, 0.143, 0.114, 0.049, gasket, 0.016);
  rim(f, 0.083, 0.133, 0.008, 0.044, 0.019, 0.014, basalt);
  rim(f, 0.067, 0.114, 0.006, 0.034, 0.009, 0.012, alloy);
  pivot(f);
  lever(f, side);
  for (const s of sides) {
    stud(f, 0.063 * s, 0.086, 0.007, 0.009);
    stud(f, 0.066 * s, -0.077, 0.007, 0.009);
  }
  annunciator(f);
  return f;
}

function harness(f: Frame, side: number) {
  const path = (t: number): Vec3 => {
    const arc = t * t * (3 - 2 * t);
    return [
      side * (0.909 - 0.181 * t + 0.009 * Math.sin(Math.PI * t)),
      -0.245 - 0.147 * arc - 0.045 * Math.sin(Math.PI * t),
      -0.879 - 0.153 * t,
    ];
  };
  f.pipe(
    Array.from({ length: 21 }, (_, i) => path(i / 20)),
    0.011,
    gasket,
    12,
  );
  for (const [start, end] of [
    [0.082, 0.244],
    [0.653, 0.708],
    [0.82, 0.876],
  ]) {
    f.pipe([path(start), path(end)], 0.0143, basalt, 12);
    f.pipe([path(end - 0.028), path(end + 0.019)], 0.0157, start < 0.1 ? lacquer : alloy, 12);
  }
}

export function locks(f: Frame) {
  for (const side of sides) {
    const x = side * 0.986;
    f.pipe(
      [
        [x, -0.137, -0.889],
        [x, -0.192, -0.881],
        [x, -0.349, -0.882],
      ],
      0.047,
      carbon,
      10,
    );
    f.pipe(
      [
        [x, -0.167, -0.887],
        [x, -0.191, -0.882],
      ],
      0.051,
      alloy,
      10,
    );
    f.pipe(
      [
        [x, -0.282, -0.885],
        [side * 0.962, -0.379, -0.849],
        [side * 0.926, -0.532, -0.757],
      ],
      0.065,
      basalt,
      10,
    );
    harness(f, side);
    mount(f, head(side), side);
  }
}

export function lamps() {
  const f = new Frame();
  for (const side of sides) {
    const row = new Frame();
    const bulbs = new Frame();
    for (let i = -1; i <= 1; i++)
      bulbs.block([i * 0.026, 0, 0.009], [0.017, 0.009, 0.006], [1, 1, 1], 0.002);
    row.add(bulbs.finish(), gearPanel);
    mount(f, row, side);
  }
  return f.finish();
}
export function landing(item: Instance, { flight: f, darkness }: Instruments) {
  const stowed = f.gear < 0.02;
  item.tint = f.crashed
    ? [1, 0.046, 0.017]
    : f.gear > 0.98
      ? [0.092, 0.893, 0.642]
      : stowed
        ? [0.38, 0.535, 0.694]
        : [1, 0.361, 0.026];
  item.emissive = (stowed && !f.crashed ? 0.103 : 1.26) * (1 - 0.43 * darkness);
}
