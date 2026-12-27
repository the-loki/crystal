import { multiply, transform } from "@crystal/geometry";
import {
  axial,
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
  zero,
} from "./frame.ts";

function sensor() {
  const f = new Frame();
  f.drum(zero, 6.72, 19, steel, 6.72, 16, axial);
  f.block([0, 0, 22], [9, 11, 33], iron, 1.1);
  for (const s of [-1, 1]) {
    f.beam([0, s * 4, 0], [0, s * 11, 22], 3, 1.92, steel);
    f.block([0, s * 8, 24], [4.72, 6, 22], ceramic, 0.65);
    f.block([0, s * 9, 26], [5.12, 3, 13], orange);
    f.block([0, s * 11, 24], [1.75, 1.61, 17.6], frost);
  }
  f.drum([0, 0, 36], 7.91, 10, ceramic, 7.41, 12, axial);
  f.drum([0, 0, 41], 8, 3.1, coal, 7.98, 16, axial);
  f.drum([0, 0, 43], 7.94, 1.93, frost, 7.6, 16, axial);
  f.drum([0, 0, 45], 7.52, 2, iron, 6.13, 16, axial);
  f.drum([0, 0, 46], 4.17, 1.2, frost, 3.98, 14, axial);
  return f.finish();
}

// The co-rotating array folds north behind the barrel in daylight.
export function corona(site: Site, axis: Float32Array) {
  const sockets = new Frame();
  const seats = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI * 0.5 + (i - 4) * 0.202;
    sockets.beam(polar(162, a, -22), polar(175, a, -56), 15, 11, iron);
    sockets.block(polar(175, a, -49), [13, 21, 5], orange, 0, [0, 0, a]);
    return transform(polar(175, a, -57), [0, 0, a]);
  });
  const frame = site.add(sockets.finish(), [axis]);
  const eyes = site.add(
    sensor(),
    seats.map(() => transform()),
    1409,
  );
  let last = NaN,
    cover = NaN;
  return (pitch: number, phase: number) => {
    if (pitch === last && phase === cover) return;
    last = pitch;
    cover = phase;
    for (const [i, item] of eyes.instances.entries()) {
      const k = Math.abs(i - 4);
      const open = ramp(phase, 0.528 + k * 0.064, 0.742 + k * 0.063);
      const arm = transform(zero, [0, Math.PI - open * 1.647, 0]);
      item.model.set(multiply(axis, multiply(seats[i], arm)));
      item.parameter = open;
    }
    frame.revision++;
    eyes.revision++;
  };
}
