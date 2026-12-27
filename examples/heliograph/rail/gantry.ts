import { transform } from "@crystal/geometry";
import {
  amber,
  Frame,
  glass,
  ice,
  ink,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import { bays, type Terminal } from "./terminal.ts";
import type { Yard } from "./yard.ts";

function fence() {
  const f = new Frame();
  f.block([0, 1.123, 0], [15.774, 0.177, 0.177], zinc);
  f.block([0, 0.53, 0], [15.761, 0.133, 0.133], iron);
  f.block([0, 0.062, 0], [15.776, 0.226, 0.333], steel);
  for (const x of [-7.9, -3.95, 0, 3.95]) {
    f.block([x, 0.424, 0], [0.261, 1.564, 0.291], iron);
    f.block([x, 1.131, 0], [0.318, 0.226, 0.339], saffron);
  }
  return f.finish();
}

function walkway() {
  const f = new Frame();
  f.block([0, 22.057, 21.864], [31.962, 0.644, 4.96], iron);
  f.block([0, 23.44, 24.164], [31.937, 0.16, 0.16], zinc);
  f.block([0, 22.966, 24.164], [31.937, 0.126, 0.123], steel);
  for (let i = -15.99; i < 15.99; i += 4)
    f.block([i, 22.818, 24.164], [0.172, 1.427, 0.217], steel);
  for (const s of sides) {
    const x = 12.23 * s;
    f.beam([x, 18.9, 16.214], [x, 21.787, 23.349], 0.691, 0.788, ink);
    f.block([x, 25.726, 20.225], [3.463, 6.927, 0.762], iron);
    f.block([x, 24.717, 20.624], [2.83, 4.182, 0.227], steel);
    f.block([x, 25.183, 20.786], [1.744, 0.926, 0.161], glass);
    f.block([x, 27.414, 20.926], [1.969, 0.442, 1.034], amber);
    f.block([x, 24.068, 20.845], [1.581, 0.229, 0.196], saffron);
  }
  f.block([0, 25.491, 20.212], [17.341, 4.734, 0.57], ink);
  for (let i = 0; i < 7; i++)
    f.block([0, 23.631 + i * 0.611, 20.633], [16.913, 0.213, 0.515], iron, 0, [-0.271, 0, 0]);
  for (const x of [-7.078, -2.411, 2.411, 7.078])
    f.block([x, 25.217, 20.897], [0.291, 4.972, 0.217], steel);
  f.block([0, 20.814, 22.931], [9.491, 0.537, 0.767], steel);
  f.block([0, 20.717, 23.332], [7.142, 0.217, 0.369], ice);
  return f.finish();
}

function canopy() {
  const f = new Frame();
  for (const s of sides) {
    for (let i = 0; i < 4; i++) {
      const x = s * (8 + i * 16);
      f.block([x, 17.554, 0], [1.774, 1.087, 24.671], steel);
      f.block([x, 16.851, 0], [2.413, 0.46, 23.47], iron);
      f.block([x, 16.602, 0], [1.872, 0.287, 5.363], ice);
    }
    f.block([0, 17.318, s * 11.624], [127.573, 1.43, 1.27], steel);
    f.block([0, 16.714, s * 11.633], [128.12, 0.347, 1.49], zinc);
    f.block([0, 15.997, s * 10.921], [127.892, 0.648, 0.594], oxblood);
    f.block([s * 68.049, 24.513, 0], [3.122, 9.538, 26.868], iron);
    f.block([s * 69.799, 24.39, 0], [0.941, 7.927, 24.587], ink);
    f.block([s * 70.33, 24.398, 0], [0.381, 5.84, 22.199], oxblood);
    for (const t of sides) {
      f.block([s * 67.886, 25.344, t * 13.077], [2.631, 13.911, 2.781], steel);
      f.block([s * 68.479, 31.871, t * 13.061], [1.17, 1.41, 1.316], amber);
      for (let j = 0; j < 4; j++)
        f.block([s * 69.222, 20.537 + j * 2.171, t * 13.093], [0.752, 0.756, 2.356], saffron, 0, [
          0.47 * t,
          0,
          0,
        ]);
    }
  }
  return f.finish();
}

function mast() {
  const f = new Frame();
  f.block([0, 7.4, 0], [15.45, 13.41, 1.362], steel);
  f.block([0, 7.38, 0.66], [14.17, 12.529, 0.447], iron);
  for (const s of sides) {
    f.block([s * 5.781, 6.421, 0.939], [1.561, 9.136, 0.762], wine);
    f.block([s * 5.767, 9.118, 1.249], [0.661, 3.891, 0.513], amber);
    f.block([s * 5.883, 1.824, 1.271], [2.183, 2.62, 1.921], steel);
  }
  f.block([0, 7.461, 0.956], [6.836, 7.677, 0.661], ink);
  for (let i = 0; i < 9; i++) f.block([0, 4.396 + 0.762 * i, 1.217], [6.386, 0.249, 0.532], iron);
  f.block([0, 13.491, 0.976], [13.824, 0.638, 1.451], zinc);
  f.block([0, 12.641, 1.29], [6.341, 0.456, 0.773], ice);
  return f.finish();
}

export function gantries(yard: Yard, sites: Terminal[]) {
  const bars = [],
    stages = [],
    lids = [],
    posts = [];
  for (const { base, half, rail } of sites) {
    for (const c of bays) lids.push({ model: transform(base(c)) });
    for (const s of sides) {
      const turn = [0, s === 1 ? 0 : Math.PI, 0] as const;
      for (let j = 0; j < 45; j++)
        bars.push({ model: transform(base((j - 22) * 15.8, 0, s * (half - 1.496)), turn) });
      for (const c of bays) {
        for (const t of sides)
          posts.push({ model: transform(base(c + t * 64, 0, s * (rail + 6.189)), turn) });
        for (const offset of [-48, -16, 16, 48])
          stages.push({ model: transform(base(c + offset), turn) });
      }
    }
  }
  const detail = { kind: 2260, shadow: false };
  yard.add(fence(), bars, { ...detail, range: 213 });
  yard.add(walkway(), stages, { ...detail, range: 476 });
  yard.add(canopy(), lids, { ...detail, range: 1407 });
  yard.add(mast(), posts, { ...detail, range: 1043 });
}
