import { lathe, surface, transform, type Vec3 } from "@crystal/geometry";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
  amber,
  basanite,
  chalk,
  copper,
  dark,
  Mason,
  oldGold,
  patina,
  plate,
  radial,
  random,
  rock,
  silt,
  tau,
  zero,
} from "./masonry.ts";

const pi = Math.PI;
const eighth = tau / 8;
const facet: [number, number, number] = [0, pi / 8, 0];
const violet = [0.036, 0.082, 0.087] as const;
function cornice() {
  const walls = new Mason(),
    ornament = new Mason(),
    roof = new Mason();
  walls.drum([0, 0.16, 0], 4.34, 0.32, rock, 4.34, 8, facet);
  walls.drum([0, 0.42, 0], 4.3, 0.22, chalk, 3.87, 8, facet);
  walls.drum([0, 1.9, 0], 3.62, 2.91, silt, 3.47, 8, facet);
  walls.drum([0, 3, 0], 4.01, 0.48, rock, 4.43, 8, facet);
  const bay = new Mason();
  bay.block([0, 1.749, 3.32], [2.241, 2.674, 0.182], dark);
  bay.block([0, 1.576, 3.441], [2.056, 1.87, 0.121], basanite);
  for (let j = -2; j <= 2; j++) {
    bay.block(
      [j * 0.368, 1.634, 3.517],
      [0.118, 1.69, 0.082],
      j % 2 === 0 ? [0.398, 0.112, 0.011, 0.7] : alloy,
    );
  }
  for (const y of [0.931, 1.811, 2.27]) {
    bay.block([0, y, 3.558], [2.1, 0.064, 0.065], alloy);
  }
  for (const s of [-1, 1]) {
    bay.block([s * 1.123, 1.78, 3.463], [0.228, 2.561, 0.422], patina);
    bay.block([s * 1.123, 1.79, 3.695], [0.06, 2.529, 0.095], copper);
    bay.block([s * 1.123, 2.78, 3.49], [0.406, 0.18, 0.542], oldGold);
    bay.block([s * 0.823, 2.694, 3.73], [1.032, 0.154, 1.173], alloy, 0, [0, 0, -s * 0.493]);
  }
  plate(
    bay,
    [
      [-1.07, 2.472],
      [0, 3.22],
      [1.07, 2.472],
      [0, 2.191],
    ],
    3.708,
    0.22,
    dark,
    copper,
  );
  bay.block([0, 2.617, 3.741], [0.246, 0.246, 0.083], amber, 0, [0, 0, pi / 4]);
  const front = bay.finish();
  for (let i = 0; i < 8; i++) {
    const a = i * eighth;
    ornament.add(front, zero, [0, a, 0]);
    walls.drum(radial(3.88, 1.624, a + pi / 8), 0.189, 2.74, chalk, 0.151, 8);
  }
  const pitch = (u: number, v: number): Vec3 => {
    const width = 4.98 - v * 2.86;
    const s = u * 2 - 1;
    const y = 3.03 + 1.517 * v * v + 0.756 * (1 - v) ** 2 * Math.abs(s) ** 3.24;
    return [width * 0.414214 * s, y, width];
  };
  const panel = surface(12, 6, pitch, violet);
  const fascia = surface(
    12,
    1,
    (u, v) => {
      const [x, y, z] = pitch(u, 0);
      return [x, y - 0.207 * (1 - v), z];
    },
    dark,
  );
  const trim = new Mason();
  trim.trace((t) => pitch(t, 0), 0.048, oldGold, 12, 5);
  trim.trace((t) => pitch(1, t), 0.084, copper, 7, 5);
  trim.trace((t) => pitch(t, 0.904), 0.052, patina, 7, 5);
  const [x, y, z] = pitch(1, 0);
  trim.wire(
    [
      [x * 0.911, y - 0.132, z * 0.912],
      [x, y, z],
      [x * 1.081, y + 0.179, z * 1.081],
      [x * 1.19, y + 1.03, z * 1.147],
    ],
    (t) => 0.14 * (1 - t) + 0.012,
    alloy,
    6,
  );
  trim.drum([x * 0.989, y - 0.464, z * 0.983], 0.109, 0.42, amber, 0.064, 6);
  trim.block([0, 2.826, 3.975], [3.182, 0.12, 0.218], oldGold);
  const edges = trim.finish();
  for (let i = 0; i < 8; i++) {
    const a: Vec3 = [0, i * eighth, 0];
    roof.add(panel, zero, a);
    ornament.add(fascia, zero, a);
    ornament.add(edges, zero, a);
  }
  return { stone: mapStone(walls.finish(), 3.71), bronze: ornament.finish(), tile: roof.finish() };
}

function finial() {
  const f = new Mason();
  f.add(
    lathe(
      [
        [2.583, 0],
        [2.712, 0.378],
        [2.69, 0.594],
        [1.676, 1.083],
        [1.219, 1.479],
        [0.849, 2.542],
        [0.436, 3.72],
        [0.134, 5.199],
        [0.021, 6.23],
      ],
      18,
      patina,
    ),
  );
  for (let i = 0; i < 7; i++) {
    const y = 1.142 + i * 0.494,
      r = 1.941 - i * 0.247;
    f.drum([0, y, 0], r, 0.21, copper, r * 0.846, 18);
    f.halo([0, y - 0.101, 0], r * 0.96, 0.074, i % 2 === 0 ? oldGold : alloy, zero, 20);
  }
  f.ell([0, 4.749, 0], [0.272, 0.411, 0.272], amber, zero, 12);
  f.drum([0, 6.17, 0], 0.11, 2.84, oldGold, 0.002, 8);
  for (let j = 0; j < 8; j++) {
    const a = j * eighth;
    f.wire(
      [radial(1.605, 0.457, a), radial(1.873, 1.562, a), radial(1.379, 2.883, a)],
      (t) => 0.137 * (1 - t) + 0.021,
      copper,
      5,
    );
  }
  return f.finish();
}

// Towers stand on buttresses that continue down into the gorge.
const skyline = [
  [0, 8.2, 110, 3.04, 7, 1.02],
  [19, 3.5, 99, 2.06, 4, 1.06],
  [-23, -1.4, 106, 2.67, 5, 0.77],
  [28, 15, 131, 2.39, 5, 1.187],
  [-13, 12, 136, 2.3, 5, 1.116],
  [-35, 1.4, 82, 1.638, 4, 1.12],
  [34, 4.2, 80, 1.973, 3, 0.849],
  [33, 4.4, 52, 1.72, 3, 1.263],
  [-33, -0.91, 44, 1.656, 2, 1.121],
  [26, -3, 26, 1.5, 2, 0.94],
  [-36, 6.7, 17, 2.126, 4, 1.04],
  [28, 3.19, 10, 1.6, 2, 1.187],
  [-29, -2.8, -6, 1.437, 3, 0.87],
  [-11, 3, -45, 1.5, 2, 0.94],
  [18, 6, -52, 2.71, 4, 1.17],
];
export function shrines(site: Site) {
  const rows = skyline,
    crown: Float32Array[] = [],
    floors: Float32Array[] = [];
  const base = new Mason(),
    rng = random(13181);
  for (const [x, y, z, scale, n, stretch] of rows) {
    const yaw = rng(-0.18, 0.18);
    const h = y + 31,
      r = scale * 4.62;
    base.drum([x, y - h * 0.5, z], r * 1.164, h, rock, r * 0.892, 12, [0, yaw, 0]);
    for (let j = 0; j < 3; j++) {
      base.drum(
        [x, y - scale * (j * 1.331 + 0.543), z],
        r * (1.006 - j * 0.04),
        scale * 1.126,
        j % 2 ? silt : chalk,
        r * (1.096 - j * 0.04),
        12,
        [0, yaw, 0],
      );
    }
    for (let j = 0; j < 8; j++) {
      const a = j * eighth + yaw;
      base.block(
        [x + Math.sin(a) * r * 0.956, y - h * 0.5 - 1, z + Math.cos(a) * r * 0.956],
        [r * 0.24, h, r * 0.27],
        silt,
        0,
        [0, a, 0],
      );
    }
    let size = scale,
      level = y;
    for (let i = 0; i < n; i++) {
      floors.push(transform([x, level, z], [0, yaw, 0], [size, size * stretch, size]));
      level += 4.058 * size * stretch;
      size *= 0.871;
    }
    crown.push(transform([x, level, z], [0, yaw, 0], size));
    for (let j = 0; j < 18; j++) {
      const a = rng(0, tau);
      site.plants.push({
        kind: "ivy",
        height: rng(0.82, 2.69) * scale,
        position: [x + 0.964 * r * Math.sin(a), y, z + 0.964 * r * Math.cos(a)],
      });
    }
  }
  site.add("blocks", mapStone(base.finish(), 6.6));
  const { stone, tile, bronze } = cornice();
  site.add("moss", stone, floors);
  site.add("bronze", bronze, floors);
  site.add("roof", tile, floors);
  site.add("bronze", finial(), crown);
}
