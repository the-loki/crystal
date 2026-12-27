import { bake, transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { Frame } from "../solar/frame.ts";
import { alloy, basalt, carbon, gasket, housing, lacquer, porcelain, rim, sides } from "./case.ts";
import { stud } from "./hardware.ts";
import { sideLights } from "./service.ts";
import type { Instruments, readout } from "./state.ts";

function bracket(anchor: boolean) {
  const f = new Frame();
  housing(f, anchor ? 0.059 : 0.047, 0.036, 0.091, 0.021, carbon, 0.008);
  rim(f, anchor ? 0.055 : 0.045, 0.034, 0.006, 0.018, 0.012, 0.009, basalt);
  for (const side of sides) stud(f, side * 0.028, -0.003, 0.007, 0.008);
  f.block([0, 0, 0.007], [0.018, 0.051, 0.011], anchor ? lacquer : alloy, 0.004);
  f.block([0, -0.009, 0.013], [0.013, 0.005, 0.003], gasket);
  return bake(
    f.finish(),
    transform([0, 0, 0], [0, 0, 0], anchor ? [0.86, 0.92, 0.75] : [0.72, 0.86, 0.51]),
  );
}

export function forehead(frame: Frame, arch: (t: number, z: number, offset?: number) => Vec3) {
  const top = bracket(true),
    strap = bracket(false);
  for (const s of sides) {
    for (const a of [0.343, 0.763, 1.171, 1.437]) {
      const t = s * a;
      const [x, y, z] = arch(t, -0.987);
      const b = arch(t + 0.001, -0.987);
      const roll = Math.atan2(b[1] - y, b[0] - x);
      frame.add(a < 0.5 ? top : strap, [x, y, z], [0, -0.394 * s, roll]);
    }
    const cable = Array.from({ length: 34 }, (_, i) =>
      arch(s * (0.331 + 0.037 * i), -1.027, 0.026),
    );
    frame.pipe(cable, 0.007, basalt, 6);
    const secondary = cable.map(([x, y, z]): Vec3 => [x, y + 0.003, z + 0.009]);
    frame.pipe(secondary, 0.0034, porcelain, 6);
  }
  const f = new Frame();
  housing(f, 0.222, 0.039, 0.093, 0.03, carbon, 0.008);
  rim(f, 0.213, 0.035, 0.004, 0.022, 0.011, 0.011, basalt);
  for (const side of sides) {
    stud(f, side * 0.183, 0, 0.004, 0.009);
    f.block([side * 0.089, -0.003, 0.005], [0.129, 0.021, 0.011], gasket, 0.004);
    f.beam([side * 0.186, 0, -0.032], [side * 0.338, 0.018, -0.037], 0.032, 0.046, basalt);
    f.beam([side * 0.215, -0.016, -0.023], [side * 0.322, -0.004, -0.022], 0.012, 0.012, alloy);
  }
  frame.add(f.finish(), [0, 0.65, -0.991], [0.417, 0, 0]);
}

export function caution() {
  const source = new Frame(),
    f = new Frame();
  for (const s of sides)
    for (let i = 0; i < 6; i++) {
      source.block(
        [s * (0.039 + i * 0.02), -0.003, 0.013],
        [0.015, 0.008, 0.006],
        [1, 1, 1, ((s < 0 ? 5 - i : 6 + i) + 0.5) / 12],
      );
    }
  sideLights(f);
  f.add(source.finish(), [0, 0.65, -0.991], [0.417, 0, 0]);
  return f.finish();
}
export function warn(m: Instance, input: Instruments, nav: ReturnType<typeof readout>) {
  const { scan, time, flight, darkness } = input;
  const pulse = 0.78 + 0.13 * Math.sin(time * 4.6);
  const scanning = scan > 0.001;
  const intensity = nav.alert ? 1.54 : scan >= 0.999 ? 1.18 : scanning ? pulse : 0.086;
  m.roughness = scan;
  m.metallic = Number(nav.alert);
  m.tint = flight.crashed
    ? [1, 0.02, 0.01]
    : nav.alert
      ? [1, 0.347, 0.029]
      : scanning
        ? [0.132, 0.853, 0.976]
        : [0.39, 0.431, 0.319];
  m.emissive = intensity * (1 - 0.53 * darkness);
}
