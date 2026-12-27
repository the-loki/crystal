import type { Color, MeshData } from "@crystal/geometry";
import { axial, Frame } from "../solar/frame.ts";
import { alloy, basalt, carbon, gasket, housing, lacquer, porcelain, rim, sides } from "./case.ts";
import { stud } from "./hardware.ts";
import { mark } from "./placards.ts";

function repeater(f: Frame, station: MeshData, s: number) {
  if (!s) return f.add(station, [0, -0.516, 0.936], [-0.392, Math.PI, 0]);
  f.add(station, [s * 0.862, -0.543, -0.088], [-0.35, -s * Math.PI * 0.5, 0]);
}

export function sideLights(f: Frame) {
  const g = new Frame();
  for (let i = 0; i < 12; i++) {
    g.block([(i - 5.5) * 0.027, 0.067, 0.028], [0.019, 0.009, 0.006], [1, 1, 1, (i + 0.5) / 12]);
  }
  const mesh = g.finish();
  for (const s of [-1, 0, 1]) repeater(f, mesh, s);
}

function plug(f: Frame, x: number, y: number, color: Color) {
  f.drum([x, y, 0.021], 0.031, 0.021, basalt, 0.029, 12, axial);
  f.drum([x, y, 0.033], 0.024, 0.016, alloy, 0.021, 12, axial);
  f.drum([x, y, 0.043], 0.017, 0.012, color, 0.017, 12, axial);
  f.drum([x, y, 0.054], 0.011, 0.021, gasket, 0.01, 12, axial);
}
function receiver(f: Frame, s: number) {
  const g = new Frame();
  housing(g, 0.257, 0.139, 0.183, 0.048, carbon, 0.016);
  rim(g, 0.245, 0.131, 0.012, 0.039, 0.019, 0.014, basalt);
  rim(g, 0.211, 0.105, 0.011, 0.027, 0.009, 0.01, alloy);
  for (const k of sides) for (const n of sides) stud(g, k * 0.214, n * 0.087, 0.012, 0.009);
  g.block([0, 0.067, 0.009], [0.354, 0.032, 0.028], gasket, 0.006);
  g.add(mark(s === 0 ? "DATA" : "LINK", 0.021), [0, 0.015, 0.008]);
  for (const k of sides) {
    plug(g, 0.154 * k, -0.019, k > 0 ? lacquer : porcelain);
    g.add(mark(k > 0 ? "TX" : "RX", 0.012), [k * 0.093, 0.017, 0.007]);
    g.pipe(
      [
        [k * 0.154, -0.019, 0.063],
        [k * 0.151, -0.062, 0.081],
        [k * 0.127, -0.102, 0.072],
        [k * 0.099, -0.132, 0.015],
      ],
      0.009,
      gasket,
      8,
    );
    g.block([k * 0.097, -0.114, 0.033], [0.037, 0.033, 0.059], basalt, 0.005);
  }
  for (let i = -3; i <= 3; i++) g.block([i * 0.021, -0.049, 0.008], [0.011, 0.048, 0.012], basalt);
  repeater(f, g.finish(), s);
}

function cooler() {
  const f = new Frame();
  housing(f, 0.166, 0.161, 0.141, 0.056, gasket, 0.017);
  rim(f, 0.16, 0.152, 0.011, 0.041, 0.021, 0.016, basalt);
  f.add(mark("COOL", 0.017), [0, 0.105, 0.007]);
  f.block([0, -0.023, 0.004], [0.238, 0.181, 0.018], carbon, 0.009);
  for (let i = -4; i <= 4; i++) {
    const w = 0.226 - 0.012 * Math.max(0, Math.abs(i) - 2);
    f.block([0, i * 0.019 - 0.021, 0.016], [w, 0.007, 0.024], basalt, 0, [-0.45, 0, 0]);
  }
  for (const s of sides) {
    stud(f, 0.092 * s, 0.105, 0.015, 0.01);
    f.block([s * 0.137, 0, 0.017], [0.007, 0.161, 0.007], alloy);
  }
  return f.finish();
}
export function sidewalls(frame: Frame) {
  const vents = cooler();
  receiver(frame, 0);
  for (const s of sides) {
    receiver(frame, s);
    frame.add(vents, [s * 0.818, -0.557, 0.411], [-0.275, -s * 1.721, 0]);
    frame.pipe(
      [
        [s * 0.841, -0.635, -0.456],
        [s * 0.802, -0.819, -0.464],
        [s * 0.812, -1.034, 0.63],
      ],
      0.044,
      carbon,
      8,
    );
    frame.pipe(
      [
        [s * 0.866, -0.383, -0.77],
        [s * 0.852, -0.466, -0.627],
        [s * 0.858, -0.473, -0.413],
      ],
      0.014,
      gasket,
      8,
    );
    frame.pipe(
      [
        [s * 0.854, -0.394, -0.772],
        [s * 0.834, -0.478, -0.634],
        [s * 0.852, -0.487, -0.417],
      ],
      0.008,
      basalt,
      8,
    );
    frame.pipe(
      [
        [s * 0.945, -0.422, -0.719],
        [s * 0.834, -0.469, -0.652],
        [s * 0.824, -0.472, -0.461],
        [s * 0.932, -0.417, -0.381],
      ],
      0.028,
      carbon,
      10,
    );
    frame.beam([s * 0.814, -0.451, -0.62], [s * 0.812, -0.452, -0.472], 0.009, 0.012, alloy);
  }
}
