import { multiply, transform } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { across, axial, Frame, polar, tau } from "../solar/frame.ts";
import {
  alloy,
  basalt,
  carbon,
  cyan,
  filter,
  gasket,
  honey,
  housing,
  lacquer,
  porcelain,
  rim,
  sides,
} from "./case.ts";
import { stud } from "./hardware.ts";
import { mark } from "./placards.ts";
import type { Instruments, readout } from "./state.ts";

function base(s: number) {
  const f = new Frame();
  housing(f, 0.168, 0.234, 0.243, 0.061, carbon, 0.027);
  rim(f, 0.161, 0.225, 0.018, 0.055, 0.026, 0.021, basalt);
  rim(f, 0.145, 0.211, 0.011, 0.052, 0.014, 0.016, alloy);
  for (const side of sides) {
    stud(f, side * 0.115, 0.18, 0.016, 0.012);
    stud(f, side * 0.115, -0.18, 0.016, 0.012);
  }
  if (s > 0) f.add(mark("SCAN", 0.021), [0, 0.172, 0.009]);
  f.pipe(
    [
      [-0.118, -0.135, 0.02],
      [-0.117, -0.121, 0.089],
      [-0.081, -0.114, 0.119],
      [0.08, -0.114, 0.119],
      [0.12, -0.121, 0.089],
      [0.122, -0.135, 0.02],
    ],
    0.012,
    basalt,
    10,
  );
  return f;
}

function quadrant() {
  const f = base(-1);
  f.block([0, 0.022, 0.008], [0.164, 0.231, 0.04], gasket, 0.018);
  for (const side of sides) {
    f.block([side * 0.031, 0.022, 0.029], [0.038, 0.21, 0.01], carbon, 0.004);
    f.block([side * 0.075, 0.022, 0.034], [0.007, 0.193, 0.008], alloy);
    for (let i = 0; i < 13; i++) {
      const y = i * 0.016 - 0.074;
      const tone = i === 12 ? lacquer : i % 3 === 0 ? cyan : porcelain;
      f.block([side * 0.097, y, 0.022], [i % 3 === 0 ? 0.023 : 0.012, 0.005, 0.008], tone);
    }
  }
  f.drum([0, -0.155, 0.03], 0.015, 0.171, basalt, 0.015, 16, across);
  return f.finish();
}
export function handle() {
  const f = new Frame();
  for (const side of sides) {
    f.block([side * 0.03, 0, 0.063], [0.018, 0.037, 0.136], basalt, 0.006);
    f.block([side * 0.03, 0, 0.099], [0.023, 0.043, 0.055], alloy, 0.005);
    f.drum([side * 0.081, 0, 0.151], 0.042, 0.026, basalt, 0.042, 20, across);
    f.drum([side * 0.096, 0, 0.151], 0.032, 0.009, alloy, 0.032, 16, across);
  }
  f.drum([0, 0, 0.151], 0.037, 0.141, carbon, 0.037, 24, across);
  for (let i = -4; i <= 4; i++)
    f.drum([i * 0.014, 0, 0.151], 0.039, 0.008, gasket, 0.039, 20, across);
  f.block([0, 0, 0.188], [0.127, 0.032, 0.017], lacquer, 0.005);
  f.block([0, 0, 0.197], [0.063, 0.023, 0.008], gasket, 0.003);
  f.add(mark("PWR", 0.015), [0, 0, 0.203]);
  for (const s of sides) f.block([s * 0.047, 0, 0.198], [0.021, 0.005, 0.006], porcelain);
  return f.finish();
}

function bearing() {
  const f = base(1);
  f.drum([0, 0.017, 0.013], 0.124, 0.031, gasket, 0.124, 48, axial);
  const rotor = new Frame();
  rotor.hoop(0.106, 0.016, 0.032, 0.018, basalt, 48);
  rotor.hoop(0.084, 0.013, 0.026, 0.024, alloy, 48);
  rotor.drum([0, 0, 0.023], 0.086, 0.024, filter, 0.086, 48, axial);
  for (let i = 0; i < 36; i++) {
    const a = (i * tau) / 36;
    const r = i % 9 === 0 ? 0.018 : 0.011;
    rotor.block(polar(0.107, a, 0.045), [r, 0.004, 0.006], i % 9 === 0 ? honey : porcelain, 0, [
      0,
      0,
      a,
    ]);
  }
  f.add(rotor.finish(), [0, 0.017, 0]);
  return f.finish();
}
export function rotor() {
  const f = new Frame();
  f.hoop(0.074, 0.007, 0.017, 0.013, carbon, 48);
  f.hoop(0.047, 0.015, 0.021, 0.024, basalt, 40);
  f.hoop(0.025, 0.007, 0.026, 0.017, alloy, 32);
  f.drum([0, 0, 0.016], 0.024, 0.033, cyan, 0.017, 32, axial);
  for (const s of sides) {
    f.beam([s * 0.019, 0, 0.043], [s * 0.071, 0, 0.041], 0.007, 0.008, alloy);
    f.block([0, s * 0.052, 0.038], [0.011, 0.072, 0.014], s < 0 ? basalt : honey);
  }
  return f.finish();
}

function pod(side: number) {
  const position = [side * 0.491, -0.827, -0.632] as const;
  const rotation = [-0.879, -side * 0.557, 0] as const;
  return { position, rotation, model: transform(position, rotation) };
}
const left = pod(-1),
  right = pod(1);
const lever = multiply(left.model, transform([0, 0.019, 0.014]));
const spindle = multiply(right.model, transform([0, 0.017, 0.035]));

export function consoles(f: Frame) {
  f.add(quadrant(), left.position, left.rotation);
  f.add(bearing(), right.position, right.rotation);
}

export function actuate(
  model: Float32Array,
  grip: Instance,
  scanner: Instance,
  input: Instruments,
  nav: ReturnType<typeof readout>,
) {
  const a = (0.5 - input.flight.throttle) * 1.24;
  const t = nav.range < 0 ? input.flight.heading : -nav.course;
  grip.model.set(multiply(multiply(model, lever), transform([0, 0, 0], [a, 0, 0])));
  scanner.model.set(
    multiply(multiply(model, spindle), transform([0, 0, 0], [0, 0, t - input.scan * tau])),
  );
  grip.metallic = scanner.metallic = input.darkness;
}
