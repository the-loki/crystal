import { transform, type Vec3 } from "@crystal/geometry";
import { mapStone, type Site, type Update } from "./kit.ts";
import {
  alloy,
  chalk,
  copper,
  dark,
  Mason,
  oldGold,
  patina,
  rock,
  silt,
  tau,
  vermilion,
  zero,
} from "./masonry.ts";

const axle: Vec3 = [10.12, 2.63, 22.48];
const axis: Vec3 = [0, 0, Math.PI / 2];

function bearings(site: Site) {
  const stone = new Mason(),
    fittings = new Mason();
  for (const x of [8.128, 12.187]) {
    const p = (height: number, offset = 0): Vec3 => [x, axle[1] + height, axle[2] + offset];
    stone.block(p(-13.793), [1.081, 25.91, 2.36], silt);
    stone.block(p(-0.744), [1.246, 0.533, 2.68], rock, 0.087);
    stone.block(p(-0.291), [1.141, 0.531, 1.472], chalk, 0.08);
    fittings.block(p(-0.061), [0.766, 0.616, 1.352], dark, 0.097);
    fittings.drum(p(0), 0.471, 1.045, alloy, 0.471, 12, axis);
    fittings.wire([p(-0.336, 0.915), p(0.541), p(-0.336, -0.915)], 0.098, alloy, 6);
    for (const sign of [-1, 1])
      fittings.block(p(-0.414, sign * 0.915), [0.592, 0.226, 0.362], patina);
  }
  fittings.drum(axle, 0.314, 5.54, patina, 0.314, 16, axis);
  fittings.drum([7.33, axle[1], axle[2]], 0.431, 0.162, copper, 0.431, 10, axis);
  fittings.drum([7.223, axle[1], axle[2]], 0.22, 0.114, oldGold, 0.22, 8, axis);
  site.add("moss", mapStone(stone.finish(), 2.7));
  site.add("bronze", fittings.finish());
}

function rotor() {
  const wheel = new Mason();
  wheel.drum(zero, 0.816, 3.044, vermilion, 0.816, 16, axis);
  for (const side of [-1, 1]) {
    const rim: Vec3 = [side * 0.937, 0, 0];
    wheel.halo(rim, 4.334, 0.211, patina, axis, 58);
    wheel.halo(rim, 3.827, 0.108, alloy, axis, 58);
    wheel.halo([side * 1.089, 0, 0], 4.227, 0.072, oldGold, axis, 58);
    wheel.halo([side * 1.21, 0, 0], 0.846, 0.11, copper, axis, 16);
    wheel.drum([side * 1.491, 0, 0], 0.682, 0.219, patina, 0.682, 12, axis);
  }
  for (let i = 0; i < 22; i++) {
    const a = (tau * i) / 22;
    const p = (x: number, r: number): Vec3 => [x, r * Math.cos(a), r * Math.sin(a)];
    if (i % 2 === 0) {
      for (const side of [-1, 1]) {
        const x = side * 0.923;
        wheel.block(p(x, 2.532), [0.253, 3.837, 0.356], [0.128, 0.056, 0.02, 0.3], 0, [a, 0, 0]);
        wheel.drum(p(side * 1.074, 3.936), 0.127, 0.352, oldGold, 0.102, 6, axis);
      }
    }
    wheel.block(p(0, 4.39), [2.113, 0.198, 0.137], copper, 0, [a, 0, 0]);
    if (i === 6 || i === 7) continue;
    wheel.block(p(0, 4.719), [2.367, 0.791, 0.141], i % 3 ? vermilion : alloy, 0, [
      a - 0.237,
      0,
      0,
    ]);
    wheel.block(p(0, 5.028), [2.433, 0.116, 0.196], patina, 0, [a - 0.237, 0, 0]);
  }
  return wheel.finish();
}

export function waterwheel(site: Site): Update {
  bearings(site);
  const model = transform(axle);
  const row = site.add("bronze", rotor(), [model]);
  let last = NaN;
  return (_, time) => {
    if (last === time) return;
    last = time;
    const angle = time * 0.193;
    model[5] = model[10] = Math.cos(angle);
    model[6] = Math.sin(angle);
    model[9] = -model[6];
    row.revision++;
  };
}
