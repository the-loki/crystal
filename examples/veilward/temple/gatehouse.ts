import { surface, transform, type Vec3 } from "@crystal/geometry";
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
  patina,
  plate,
  random,
  rock,
  vermilion,
  zero,
} from "./masonry.ts";

// The long central lintel carries two tiers of sweeping eaves. Each face is
// built looking out of the court and mirrored around the same ridge line.
function eaves(tiles: Mason, trim: Mason, y: number, half: number, rise: number) {
  const slope = (u: number, v: number): Vec3 => {
    const s = 2 * u - 1;
    const curl = s ** 8 * (1.37 - 0.9 * v);
    return [(half - 1.71 * v) * s, y + rise * v ** 1.91 + curl, (1 - v) * (3.08 + 0.52 * s ** 6)];
  };
  tiles.add(surface(28, 9, slope, [0.044, 0.112, 0.107, 1]));
  trim.trace((u) => slope(u, 0), 0.191, patina, 32);
  trim.trace(
    (u) => {
      const [x, h, z] = slope(u, 0);
      return [x, h + 0.098, z + 0.157];
    },
    0.048,
    oldGold,
    32,
  );
  for (const u of [0, 1]) {
    tiles.add(
      surface(
        1,
        9,
        (r, v) => {
          const [x, h, z] = slope(u, v);
          return [x, h, (u ? 1 - r : r) * z];
        },
        [0.037, 0.083, 0.084, 1],
      ),
    );
    trim.trace((v) => slope(u, v), 0.103, copper);
    const [x, h, z] = slope(u, 0);
    const sign = Math.sign(x);
    trim.wire(
      [
        [x - sign * 0.32, h - 0.38, z - 0.22],
        [x, h, z],
        [x + sign * 0.39, h + 0.61, z + 0.31],
        [x + sign * 0.52, h + 1.16, z + 0.4],
      ],
      (t) => 0.179 - 0.15 * t,
      oldGold,
    );
    trim.wire(
      [
        [x, h, z],
        [x, h - 0.71, z],
      ],
      0.035,
      copper,
    );
    trim.drum([x, h - 0.77, z], 0.187, 0.24, alloy, 0.084, 8);
    trim.drum([x, h - 0.93, z], 0.052, 0.147, amber, 0.084, 8);
  }
  for (let j = -8; j <= 8; j++) {
    const t = j / 18 + 0.5;
    const [x, h, z] = slope(t, 0);
    trim.wire(
      [
        [x * 0.69, y - 0.44, 0.42],
        [x * 0.924, h - 0.29, z - 0.38],
        [x, h, z],
      ],
      0.106,
      j % 3 ? alloy : vermilion,
      5,
    );
  }
  return (x: number) => slope((x / half + 1) * 0.5, 0);
}

function wings() {
  const crest = new Mason();
  crest.block([0, 7.37, 1.04], [13.04, 1.64, 0.25], vermilion, 0.04);
  for (const [y, w, c] of [
    [6.37, 0.18, copper],
    [6.54, 0.064, oldGold],
    [8.19, 0.21, alloy],
  ] as const)
    crest.block([0, y, 1.211], [13.16, w, 0.19], c);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const x = 5.96 - 0.719 * i;
      plate(
        crest,
        [
          [s * 0.52, 7.12 - 0.086 * i],
          [s * x, 8.16 - 0.016 * i],
          [s * (x - 0.31), 7.62 - 0.113 * i],
          [s * 1.05, 6.66],
        ],
        1.36 + 0.056 * i,
        0.261,
        i % 2 ? alloy : patina,
        oldGold,
        0.19,
      );
    }
    for (let j = 0; j < 4; j++) {
      const x = s * (4.432 + 0.39 * j);
      crest.block([x, 6.89, 1.222], [0.142, 0.37, 0.136], copper, 0, [0, 0, -s * 0.29]);
    }
    crest.block([s * 5.31, 6.289, 1.337], [1.24, 0.334, 0.4], alloy);
    crest.block([s * 5.31, 6.302, 1.543], [0.83, 0.098, 0.073], amber);
  }
  diamond(crest, [0, 7.31, 1.717], 1.51, 1.262, patina, copper);
  diamond(crest, [0, 7.31, 1.807], 0.751, 1.08, dark, oldGold);
  diamond(crest, [0, 7.31, 1.914], 0.29, 0.71, amber, copper);
  for (let i = -10; i <= 10; i++) {
    const x = 0.328 * i;
    crest.block(
      [x, 11.34, 1.286],
      [0.156, 1.18, 0.081],
      i % 5 ? [0.412, 0.174, 0.031, 0.7] : alloy,
    );
  }
  for (const y of [10.86, 11.59, 11.88]) crest.block([0, y, 1.367], [7.13, 0.076, 0.092], copper);
  return crest;
}

export function gatehouse(site: Site, z: number) {
  const stone = new Mason(),
    tiles = new Mason(),
    trim = wings();
  stone.block([0, 7.52, 0], [13.41, 2.32, 2.015], rock, 0.118);
  stone.block([0, 6.31, 0], [13.6, 0.33, 2.319], chalk, 0.06);
  stone.block([0, 8.63, 0], [13.54, 0.41, 2.66], rock, 0.049);
  stone.block([0, 11.08, 0], [7.28, 2.18, 2.52], rock, 0.062);
  const lintel = eaves(tiles, trim, 8.61, 6.46, 2.62);
  for (const x of [-5.71, -4.94, 4.94, 5.71]) {
    const h = Math.abs(x) < 5 ? 6.78 : 7.29;
    const start = lintel(x),
      d = start[2];
    trim.wire([start, [x, h, d]], 0.027, alloy);
    trim.drum([x, h + 0.28, d], 0.112, 0.153, oldGold, 0.096, 8);
    trim.drum([x, h, d], 0.243, 0.29, patina, 0.106, 8);
    trim.drum([x, h - 0.179, d], 0.101, 0.108, amber, 0.079, 8);
  }
  eaves(tiles, trim, 12.07, 5.52, 2.61);
  const crest = new Mason(),
    face = trim.finish();
  for (const sign of [1, -1]) {
    const angle: Vec3 = [0, sign > 0 ? 0 : Math.PI, 0];
    crest.add(face, zero, angle);
  }
  for (const y of [11.23, 14.68]) {
    const w = y > 12 ? 3.81 : 4.75;
    crest.trace((t) => [w * (2 * t - 1), y + 0.47 * (2 * t - 1) ** 8, 0], 0.193, alloy, 24);
  }
  crest.drum([0, 15.11, 0], 0.56, 0.81, patina, 0.267, 8);
  crest.drum([0, 15.93, 0], 0.243, 0.99, oldGold, 0.017, 8);
  const rng = random(213);
  for (const x of [5.97, 4.35, 3.91, 3.49, 2.67, -4.06, -5.54]) {
    const [, y, d] = lintel(x);
    site.plants.push({
      kind: "ivy",
      position: [x, y + 0.1, z - d],
      height: rng(0.76, 2.24),
    });
  }
  const anchor: Vec3 = [0, 0, z];
  const front = transform(anchor);
  site.add("blocks", mapStone(stone.finish(), 3.4), [front]);
  site.add("bronze", crest.finish(), [front]);
  site.add("roof", tiles.finish(), [front, transform(anchor, [0, Math.PI, 0])]);
}
