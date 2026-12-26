import { transform, type Vec3 } from "@crystal/geometry";
import { courts } from "./ground.ts";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
  amber,
  chalk,
  copper,
  dark,
  diamond,
  Mason,
  oldGold,
  radial,
  random,
  rock,
  silt,
  tau,
} from "./masonry.ts";

function foundation(site: Site) {
  const base = new Mason(),
    trim = new Mason();
  const buttresses: Float32Array[] = [];
  for (const { z, r } of courts) {
    for (const [y, extra, top, h] of [
      [-1.18, 0.77, 0.84, 2.33],
      [-2.59, 0.44, 0.84, 0.71],
      [-3.13, 0.15, 0.37, 0.48],
      [-16.96, -2, 0.12, 27.3],
    ]) {
      base.drum([0, y, z], r + extra, h, y < -3 ? silt : rock, r + top, 96);
    }
    for (let j = 0; j < 24; j++) {
      const a = (j * tau) / 24;
      buttresses.push(transform(radial(r - 0.26, -3, a, z), [0, a, 0]));
    }
    for (const [y, d] of [
      [-0.26, 0.893],
      [-1.91, 0.83],
      [-2.84, 0.593],
    ]) {
      trim.halo([0, y, z], r + d, 0.078, copper, [0, 0, 0], 128);
    }
  }
  for (const [z, length] of [
    [-22, 21],
    [25, 24],
  ]) {
    base.block([0, -0.788, z], [13.52, 1.53, length], rock);
    base.block([0, -1.916, z], [12.63, 0.91, length], silt);
    for (const s of [-1, 1]) {
      trim.block([6.747 * s, -0.322, z], [0.16, 0.119, length], alloy);
      trim.block([6.473 * s, -1.546, z], [0.22, 0.121, length], oldGold);
      for (const t of [-1, 1]) {
        const f = z + t * length * 0.394;
        base.block([s * 4.79, -15.91, f], [3.84, 28.19, 3.14], rock);
        base.block([s * 4.79, -3.626, f], [4.48, 3.34, 4.36], chalk);
      }
    }
  }
  site.add("blocks", mapStone(base.finish(), 4.9));
  site.add("bronze", trim.finish());
  const leg = new Mason();
  leg.block([0, -12, 0], [1.646, 24, 1.45], silt);
  leg.block([0, -0.974, 0], [1.941, 2.61, 2.06], rock, 0.079);
  leg.block([0, -4.143, 0.122], [1.883, 0.71, 2.051], rock);
  leg.block([0, -6.93, 0.726], [0.883, 11.25, 0.446], rock);
  site.add("moss", mapStone(leg.finish(), 2.67), buttresses);
}
function wall() {
  const f = new Mason();
  f.block([0, 0.105, 0], [2.153, 0.267, 0.657], rock, 0.063);
  f.block([0, 0.294, 0], [2.113, 0.151, 0.529], chalk, 0.014);
  f.block([0, 0.459, 0], [2.082, 0.249, 0.417], silt);
  f.block([0, 0.623, 0], [2.144, 0.158, 0.536], rock, 0.035);
  f.block([-0.976, 0.498, 0], [0.395, 1.034, 0.643], rock, 0.043);
  f.block([-0.976, 0.97, 0], [0.503, 0.214, 0.711], chalk, 0.051);
  return mapStone(f.finish(), 2.511);
}
function metal() {
  const f = new Mason();
  f.block([-0.976, 0.846, 0], [0.409, 0.058, 0.652], copper);
  f.block([-0.976, 1.079, 0], [0.369, 0.076, 0.478], dark);
  f.drum([-0.976, 1.16, 0], 0.211, 0.134, alloy, 0.096, 8);
  for (const s of [-1, 1]) {
    f.block([0.107, 0.354, s * 0.25], [1.784, 0.033, 0.045], oldGold);
    f.block([0.107, 0.546, s * 0.24], [1.785, 0.058, 0.056], alloy);
    const inset = new Mason();
    diamond(inset, [0, 0.455, 0.245], 0.168, 0.117, dark, copper);
    diamond(inset, [0, 0.455, 0.26], 0.062, 0.061, amber, oldGold);
    const mark = inset.finish();
    for (let i = 0; i < 4; i++)
      f.add(mark, [-0.576 + i * 0.449, 0, 0], [0, s === 1 ? 0 : Math.PI, 0]);
  }
  return f.finish();
}

export function causeway(site: Site) {
  foundation(site);
  const rng = random(89721);
  const posts: Float32Array[] = [],
    low: Float32Array[] = [];
  function rail(p: Vec3, a: number, w: number) {
    const broken = rng() < 0.198;
    const turn = a + rng(-0.013, 0.013);
    const matrix = transform(
      p,
      [broken ? rng(-0.06, 0.06) : 0, turn, 0],
      [w / 2.15, broken ? rng(0.3, 0.63) : rng(0.91, 1.02), 1],
    );
    (broken ? low : posts).push(matrix);
  }
  for (const { r, z } of courts) {
    const n = r === 16 ? 48 : 60;
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n;
      const p = radial(r + 0.416, 0, a, z);
      if (Math.abs(p[0]) < 7.41 && (r === 16 || p[2] < z)) continue;
      rail(p, a, ((r + 0.42) * tau) / n - 0.026);
    }
  }
  for (const s of [-1, 1]) {
    for (const [z, length, n] of [
      [-32, 16.998, 8],
      [15, 19.69, 10],
    ]) {
      for (let i = 0; i < n; i++)
        rail([s * 6.39, 0, z + ((i + 0.5) * length) / n], (s * Math.PI) / 2, length / n - 0.014);
    }
  }
  site.add("moss", wall(), [...posts, ...low]);
  site.add("bronze", metal(), posts);
}
