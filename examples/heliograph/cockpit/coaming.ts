import { Frame } from "../solar/frame.ts";
import { computer } from "./approach.ts";
import { alloy, basalt, carbon, gasket, housing, porcelain, sides } from "./case.ts";
import { consoles } from "./console.ts";
import { flank } from "./dial.ts";
import { edging, outlets, retainer } from "./hardware.ts";
import { numberPlate } from "./placards.ts";
import { center } from "./primary.ts";

function flightPanel() {
  const f = new Frame();
  housing(f, 0.391, 0.157, 0.171, 0.047, gasket, 0.018);
  const outer = new Frame();
  housing(outer, 0.378, 0.146, 0.032, 0.036, basalt);
  f.add(outer.finish(), [0, 0, 0.021]);
  const inner = new Frame();
  housing(inner, 0.366, 0.137, 0.022, 0.024, carbon);
  f.add(inner.finish(), [0, 0, 0.033]);
  edging(f);
  return f.finish();
}

function wing(side: number) {
  const f = new Frame();
  housing(f, 0.271, 0.153, 0.136, 0.052, carbon, 0.02);
  f.hoop(0.109, 0.043, 0.021, 0.078, gasket, 64);
  f.hoop(0.119, 0.012, 0.06, 0.023, alloy, 64);
  f.hoop(0.092, 0.024, 0.044, 0.039, basalt, 64);
  retainer(f, side);
  return f.finish();
}

export function coaming() {
  const f = new Frame();
  f.hull(
    [
      [-1.183, 0, -0.708, 1.102, 0.421],
      [-0.691, 0, -1.234, 1.108, 0.093],
      [-0.441, 0, -1.272, 0.949, 0.121],
    ],
    carbon,
  );
  center(flightPanel(), f);
  outlets(f);
  numberPlate(f);
  consoles(f);
  computer(f);
  for (const side of sides) flank(f, wing(side), side);
  f.pipe(
    [
      [-0.938, -0.394, -0.841],
      [-0.558, -0.368, -1.076],
      [-0.35, -0.376, -1.163],
      [0, -0.376, -1.171],
      [0.35, -0.376, -1.163],
      [0.558, -0.368, -1.076],
      [0.938, -0.394, -0.841],
    ],
    0.032,
    carbon,
    12,
  );
  f.pipe(
    [
      [-0.934, -0.394, -0.808],
      [-0.56, -0.382, -1.024],
      [-0.342, -0.369, -1.111],
      [0.342, -0.369, -1.111],
      [0.56, -0.382, -1.024],
      [0.934, -0.394, -0.808],
    ],
    0.008,
    porcelain,
    10,
  );
  return f.finish();
}
