import { transform, type Vec3 } from "@crystal/geometry";
import { courts } from "./ground.ts";
import { mapStone, type Site } from "./kit.ts";
import { chalk, Mason, plus, radial, random, rock, silt, tau } from "./masonry.ts";

// Old column caps become patches of forest above the waterline.
const copse = [
  [11.33, 0.16, -21.13, 12.177],
  [-11.87, -0.53, -18.79, 8.37],
  [16.68, 1.25, -9.94, 11.13],
  [-18.23, 1.37, -7.48, 15.36],
  [16.21, -0.46, 11.63, 8.62],
  [-14.43, 0.23, 17.39, 14.53],
  [14.31, 0.448, 32.19, 12.14],
  [-10.337, -0.613, 26.47, 9.36],
  [19.19, 1.03, 39.71, 8.62],
  [-19.928, 1.36, 41.28, 12.87],
  [23.184, 1.79, 64.41, 10.73],
  [-19.07, -0.19, 68.84, 9.05],
  [-17.576, -0.58, -39.27, 13.3],
  [12.772, -0.29, -34.39, 11.219],
];
function pillars(site: Site) {
  const stones = new Mason(),
    roots = new Mason(),
    rng = random(123518);
  for (const [x, y, z, height] of copse) {
    const r = rng(2.38, 3.377),
      theta = rng(0, 1.182);
    const yaw: Vec3 = [0, theta, 0],
      h = y + 31;
    stones.drum([x, y - h * 0.5, z], r * 0.89, h, rock, r * 0.723, 8, yaw);
    stones.drum([x, y - 1.411, z], r * 0.759, 1.476, silt, r, 8, yaw);
    stones.drum([x, y - 0.489, z], r * 0.967, 0.393, chalk, r * 0.994, 8, yaw);
    stones.drum([x, y - 0.151, z], r * 1.021, 0.321, rock, r * 1.021, 8, yaw);
    site.plants.push({
      kind: height >= 11 ? "banyan" : "palm",
      position: [x, y - 0.071, z],
      height,
    });
    for (let i = 0; i < 13; i++) {
      const angle = rng(0, tau);
      const base: Vec3 = [x, y - 0.017, z];
      const at = (d: number, offset: number) => plus(base, radial(d * r, offset, angle));
      site.plants.push({
        kind: i % 4 ? "shrub" : "fern",
        position: at(rng(0.31, 0.921), 0),
        height: rng(0.49, 1.963),
      });
      site.plants.push({ kind: "ivy", position: at(0.969, -0.031), height: rng(1.68, 7.41) });
      if (i % 2) continue;
      roots.wire(
        [
          at(0.048, 0.74),
          at(0.39, 0.15),
          at(0.72, 0.061),
          at(0.992, 0.064),
          at(1.043, -0.287),
          at(1.012, -0.821),
          at(0.942, -1.873),
          at(0.821, -rng(2.57, 6.98)),
        ],
        (t) => 0.251 * (1 - t) + 0.026,
        [0.071, 0.059, 0.023, 0.4],
        6,
      );
    }
  }
  site.add("blocks", mapStone(stones.finish(), 3.53));
  site.add("bronze", roots.finish());
}

function border(site: Site) {
  const rng = random(82771);
  const chips: Float32Array[] = [];
  function garden(x: number, z: number, scale: number) {
    const tint: Vec3 = [rng(0.72, 1.241), rng(0.833, 1.163), rng(0.611, 1.167)];
    const spot = (): Vec3 => [x + rng(-0.351, 0.353), 0.004, z + rng(-0.369, 0.361)];
    site.plants.push({ kind: "fern", position: spot(), height: rng(0.298, 0.851) * scale, tint });
    if (rng() > 0.53)
      site.plants.push({
        kind: "shrub",
        position: spot(),
        height: rng(0.383, 1.033) * scale,
        tint,
      });
    for (let j = 0; j < 6; j++) {
      site.plants.push({
        kind: j % 3 ? "grass" : "moss",
        position: spot(),
        height: rng(0.101, 0.293) * scale,
        tint,
      });
    }
    for (let j = 1; j < 4; j++) {
      const size = rng(0.043, 0.297) * scale;
      const p = spot();
      chips.push(
        transform(
          [p[0], 0.012, p[2]],
          [rng(-0.047, 0.049), rng(0, tau), rng(-0.031, 0.052)],
          [size, size * rng(0.073, 0.139), size * rng(0.26, 0.811)],
        ),
      );
    }
  }
  for (const s of [-1, 1]) {
    for (const [from, to] of [
      [-31.583, -14.957],
      [15.28, 34.73],
    ]) {
      for (let z = from; z < to; z += rng(0.316, 0.969)) {
        const x = s * rng(5.353, 5.988),
          f = 0.55 + Math.sin(z * 1.25 + s) * 0.454;
        garden(x, z, rng(0.802, 1.35) * f + 0.344);
        if (rng() > 0.51)
          site.plants.push({
            kind: "ivy",
            position: [6.591 * s, -0.016, z],
            height: rng(1.197, 5.83),
          });
      }
    }
  }
  for (const { r, z } of courts) {
    for (let a = 0; a < tau; a += rng(0.043, 0.082)) {
      const [x, , d] = radial(r - 0.361, 0, a, z);
      if (Math.abs(x) < 7.477 && (r === 16 || d < z)) continue;
      const f = 0.93 + 0.263 * Math.cos(11.517 * a);
      garden(x, d, rng(0.741, 1.486) * f);
      if (rng() > 0.442)
        site.plants.push({
          kind: "ivy",
          position: radial(r + 0.84, -0.062, a, z),
          height: rng(2.26, 5.21),
        });
    }
  }
  const shard = new Mason();
  shard.drum([0, 0, 0], 0.683, 1.122, silt, 0.411, 5);
  site.add("moss", mapStone(shard.finish(), 2.14), chips);
}

export function growth(site: Site) {
  pillars(site);
  border(site);
}
