import { multiply, transform } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  Frame,
  frost,
  iron,
  orange,
  polar,
  ramp,
  type Site,
  steel,
  tau,
} from "./frame.ts";

function leaf() {
  const f = new Frame();
  // The narrow end slides towards the optical axis, inside a fixed radial guide.
  f.hull(
    [
      [0, 0, 0, 11.96, 2.61],
      [4, 0, 0, 14.4, 3.26],
      [26, 0, 0, 16.26, 3.53],
      [39, 0, 0, 15.23, 2.69],
    ],
    iron,
  );
  f.hull(
    [
      [1.04, 0, 2.66, 11.29, 0.73],
      [9.27, 1, 3.12, 12.17, 1.1],
      [25.76, 3, 3.67, 10.7, 1.36],
    ],
    steel,
  );
  f.block([0, 0.78, 2.63], [23.3, 1.4, 1.84], frost);
  for (let i = -2; i <= 2; i++) {
    f.beam(
      [i * 4.95, 3.5, 3.73],
      [i * 4.77 + 3.1, 24.11, 5.21],
      1.61,
      0.91,
      i === -2 ? orange : coal,
    );
  }
  for (const s of [-1, 1]) f.block([s * 9.2, 30, 3.65], [3, 18, 1], ceramic);
  return f.finish();
}
function carriage() {
  const f = new Frame();
  f.hoop(128, 11, 47, 3.8, iron);
  f.hoop(138, 1.73, 49.21, 1.13, amber);
  f.hoop(121, 2.3, 47, 4.93, steel);
  for (let i = 0; i < 18; i++) {
    const a = (tau * i) / 18;
    f.block(polar(128, a, 50), [21, 24, 4.6], coal, 1, [0, 0, a]);
    f.block(polar(127, a, 52), [22, 12, 4], i % 6 === 0 ? orange : ceramic, 0.81, [0, 0, a]);
    f.block(polar(128, a, 54.09), [12, 9, 1.31], iron, 0, [0, 0, a]);
    for (let j = -3; j <= 3; j++) {
      const b = a + 0.021 * j;
      f.block(polar(117, b, 50), [j ? 5 : 7, 0.92, 1.2], j ? steel : amber, 0, [0, 0, b]);
    }
    f.beam(polar(137, a, 49.2), polar(150, a, 32), 6.5, 5.4, steel);
  }
  return f.finish();
}
export function shutter(site: Site, axis: Float32Array) {
  const cage = site.add(carriage(), [axis]);
  const models = Array.from({ length: 18 }, () => transform());
  const blades = site.add(leaf(), models);
  let last = NaN,
    phase = NaN;
  return (pitch: number, active: number, eclipse: number) => {
    const coverage = eclipse * active;
    if (last === pitch && phase === coverage) return;
    last = pitch;
    phase = coverage;
    for (const [i, model] of models.entries()) {
      const a = (tau * i) / 18;
      const closed = ramp(coverage, 0.56 + i * 0.016, 0.715 + i * 0.016);
      const seat = polar(111 - 21 * closed, a, 39.6);
      model.set(multiply(axis, transform(seat, [0, 0, a - Math.PI / 2])));
      blades.instances[i].parameter = 8 * closed;
    }
    cage.instances[0].parameter = 4 * coverage;
    blades.revision++;
    cage.revision++;
  };
}
