import { surface, type Vec3 } from "@crystal/geometry";
import { axial, Frame } from "../solar/frame.ts";
import { alloy, basalt, carbon, gasket, housing, lacquer, rim, sides } from "./case.ts";
import { stud } from "./hardware.ts";
import { mark } from "./placards.ts";

// Forward end of the damped camera platform as seen when looking straight down.
function grille(f: Frame) {
  rim(f, 0.339, 0.224, 0.019, 0.062, 0.027, 0.022, basalt);
  rim(f, 0.319, 0.207, 0.016, 0.045, 0.014, 0.019, alloy);
  const vent = new Frame();
  housing(vent, 0.308, 0.196, 0.031, 0.044, gasket, 0.008);
  f.add(vent.finish(), [0, 0, 0.009]);
  for (let i = -6; i <= 6; i++) {
    const h = 0.0282 * i;
    const half = 0.29 - 0.019 * Math.max(0, Math.abs(i) - 4);
    const louvre = surface(
      16,
      4,
      (u, v) => {
        const x = u * 2 - 1;
        const rise = Math.sin(v * Math.PI);
        return [
          half * x,
          h + 0.023 * (v - 0.5) - 0.016 * x * x,
          0.004 + 0.024 * rise * (1 - x ** 8),
        ];
      },
      (_, v) => (v === 0.75 ? [0.159, 0.182, 0.19, 0.8] : basalt),
    );
    f.add(louvre);
  }
  for (const s of sides) {
    f.pipe(
      [
        [s * 0.178, -0.197, 0.013],
        [s * 0.178, -0.173, 0.035],
        [s * 0.178, 0.164, 0.035],
        [s * 0.178, 0.191, 0.012],
      ],
      0.008,
      basalt,
      10,
    );
    for (const y of sides) stud(f, s * 0.299, 0.18 * y, 0.017, 0.009);
  }
}

function cradle(frame: Frame) {
  const f = new Frame();
  housing(f, 0.492, 0.413, 0.264, 0.109, carbon, 0.032);
  rim(f, 0.472, 0.392, 0.016, 0.097, 0.031, 0.022, basalt);
  const cooling = new Frame();
  grille(cooling);
  f.add(cooling.finish(), [0, 0.071, 0]);
  const plate = new Frame();
  housing(plate, 0.071, 0.023, 0.025, 0.016, carbon, 0.006);
  plate.add(mark("COOL", 0.016), [0, 0, 0.003]);
  for (const s of sides) stud(plate, 0.052 * s, 0, 0.001, 0.007);
  f.add(plate.finish(), [0, 0.148, 0.041]);
  for (const s of sides) {
    for (const y of [-0.16, 0.084]) {
      const clip = new Frame();
      housing(clip, 0.029, 0.077, 0.024, 0.016, basalt, 0.007);
      clip.block([0, 0, 0.006], [0.031, 0.107, 0.022], gasket, 0.007);
      clip.block([0, 0, 0.018], [0.015, 0.063, 0.011], lacquer, 0.004);
      for (const j of sides) stud(clip, 0, j * 0.06, 0.001, 0.008);
      f.add(clip.finish(), [s * 0.392, y, 0.014]);
    }
    for (const t of [0.132, 0.251]) stud(f, s * t, 0.324, 0.001, 0.013);
    for (const [r, h, z, c] of [
      [0.069, 0.022, 0.018, gasket],
      [0.057, 0.016, 0.034, alloy],
      [0.051, 0.023, 0.047, carbon],
      [0.046, 0.012, 0.06, basalt],
    ] as const)
      f.drum([0.372 * s, 0.257, z], r, h, c, r, 24, axial);
  }
  frame.add(f.finish(), [0, -1.075, -0.185], [-Math.PI / 2, 0, 0]);
}

export function platform(f: Frame) {
  cradle(f);
  for (const s of sides) {
    const path: Vec3[] = [
      [s * 0.884, -0.421, -0.738],
      [s * 0.798, -0.517, -0.657],
      [s * 0.725, -0.717, -0.576],
      [s * 0.592, -0.89, -0.347],
      [s * 0.529, -0.946, -0.315],
      [s * 0.471, -0.943, -0.331],
      [s * 0.408, -0.923, -0.39],
      [s * 0.377, -0.946, -0.431],
      [s * 0.372, -0.992, -0.442],
      [s * 0.372, -1.024, -0.442],
    ];
    f.pipe(path, 0.031, gasket, 12);
    f.pipe([path[4], path[5]], 0.037, basalt, 12);
    f.drum([s * 0.372, -0.986, -0.442], 0.036, 0.021, alloy, 0.039, 24);
    f.drum([s * 0.372, -1.007, -0.442], 0.042, 0.012, lacquer, 0.042, 24);
  }
}
