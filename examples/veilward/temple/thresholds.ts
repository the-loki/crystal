import { transform, type Vec3 } from "@crystal/geometry";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
  amber,
  chalk,
  copper,
  dark,
  diamond,
  flame,
  Mason,
  oldGold,
  patina,
  plate,
  radial,
  rock,
  runic,
  silt,
  tau,
  zero,
} from "./masonry.ts";

export const gates = [
  [-17.36, 1.093],
  [16.4, 0.96],
  [33.1, 1.013],
];
export const span = 7.72;
function pier() {
  const stone = new Mason();
  stone.block([0, -12.76, 0], [2.632, 25.61, 2.87], silt);
  stone.block([0, -3.76, 0], [3.48, 4.572, 3.233], rock);
  for (const [y, w, h] of [
    [-0.79, 3.78, 1.599],
    [0.218, 3.37, 0.312],
    [0.598, 3.152, 0.511],
    [1.082, 2.92, 0.426],
    [1.36, 3.061, 0.187],
    [1.826, 2.474, 0.776],
  ]) {
    stone.block([0, y, 0], [w, h, w], h > 0.35 ? rock : chalk, 0.066);
  }
  stone.block([0, 4.85, 0], [1.885, 5.697, 1.94], silt, 0.17);
  for (const x of [-0.923, 0.923]) {
    for (const z of [-0.918, 0.918]) {
      stone.block([x, 4.84, z], [0.44, 5.627, 0.44], chalk, 0.079);
    }
  }
  for (const y of [2.227, 6.487, 7.965]) stone.block([0, y, 0], [2.48, 0.337, 2.48], rock, 0.049);
  stone.block([0, 7.602, 0], [2.196, 0.429, 2.196], chalk, 0.051);
  stone.block([0, 8.37, 0], [2.842, 0.415, 2.847], rock, 0.067);
  return mapStone(stone.finish(), 2.41);
}

function side() {
  const face = new Mason();
  face.block([0, 4.347, 1.003], [1.44, 3.921, 0.174], patina, 0.064);
  for (const s of [1, -1]) {
    face.block([s * 0.627, 4.34, 1.105], [0.043, 3.922, 0.046], copper);
    face.block([s * 0.917, 4.34, 1.141], [0.079, 4.113, 0.096], alloy);
    plate(
      face,
      [
        [s * 0.176, 2.169],
        [s * 1.32, 2.013],
        [s * 1.126, 3.868],
        [s * 0.794, 3.144],
      ],
      1.307,
      0.424,
      dark,
      copper,
    );
    face.wire(
      [
        [s * 1.037, 3.417, 1.352],
        [s * 0.591, 2.627, 1.358],
        [s * 0.31, 2.423, 1.362],
      ],
      0.043,
      oldGold,
      6,
    );
  }
  diamond(face, [0, 4.885, 1.177], 0.584, 1.264, alloy, copper);
  diamond(face, [0, 4.885, 1.253], 0.321, 0.791, dark, oldGold);
  diamond(face, [0, 4.885, 1.327], 0.101, 0.381, flame, amber);
  for (let j = 0; j < 4; j++) {
    const y = 3.693 - j * 0.244;
    face.wire(
      [
        [0.296, y, 1.151],
        [0.277, y - 0.11, 1.155],
        [-0.281, y - 0.036, 1.156],
        [-0.297, y - 0.13, 1.152],
      ],
      0.019,
      j === 0 ? runic : oldGold,
      6,
    );
    if (j % 2 === 0) face.block([0.074, y - 0.093, 1.16], [0.031, 0.174, 0.062], copper);
  }
  plate(
    face,
    [
      [-1.378, 7.683],
      [0, 7.851],
      [1.378, 7.683],
      [0.236, 6.317],
      [0, 6.241],
      [-0.224, 6.317],
    ],
    1.39,
    0.627,
    alloy,
    copper,
  );
  diamond(face, [0, 7.067, 1.467], 0.367, 0.453, patina, oldGold);
  diamond(face, [0, 7.067, 1.548], 0.132, 0.252, amber, oldGold);
  return face.finish();
}

function crown(f: Mason) {
  for (const [y, w, h] of [
    [0.431, 3.269, 0.078],
    [1.28, 3.02, 0.067],
    [2.406, 2.41, 0.119],
    [6.235, 2.295, 0.284],
    [7.444, 2.34, 0.132],
    [8.579, 2.88, 0.146],
  ]) {
    f.block([0, y, 0], [w, h, w], h > 0.08 ? alloy : oldGold, 0.023);
  }
  const face = side();
  for (let j = 0; j < 4; j++) f.add(face, zero, [0, j * Math.PI * 0.5, 0]);
  for (const i of [-1, 1])
    for (const s of [-1, 1]) {
      const tip: Vec3 = [i * 2.541, 10.321, s * 2.044];
      f.leaf([i * 0.592, 8.551, s * 0.611], tip, [i * 0.344, 0, -s * 0.411], 0.193, alloy, [
        i * 0.448,
        -0.386,
        s * 0.352,
      ]);
      f.wire(
        [[i * 0.311, 8.567, s * 0.431], [i * 1.825, 8.796, s * 1.597], tip],
        (t) => 0.17 - 0.139 * t,
        copper,
        6,
      );
      f.drum([i * 1.682, 8.54, s * 1.677], 0.136, 0.584, oldGold, 0.07, 7);
      f.drum([i * 1.682, 8.22, s * 1.677], 0.153, 0.203, patina, 0.089, 8);
    }
  f.drum([0, 8.87, 0], 0.871, 0.493, patina, 1.231, 12);
  f.halo([0, 9.113, 0], 1.189, 0.078, oldGold, zero, 27);
  f.drum([0, 9.811, 0], 0.689, 1.338, amber, 0.532, 12);
  f.drum([0, 10.491, 0], 1.127, 0.386, alloy, 0.541, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    f.wire(
      [radial(0.939, 9.081, a), radial(0.687, 9.656, a), radial(0.922, 10.389, a)],
      0.073,
      dark,
      6,
    );
  }
  f.halo([0, 10.329, 0], 1.128, 0.051, oldGold, zero, 28);
  f.drum([0, 11.483, 0], 0.514, 1.846, patina, 0.047, 12);
  for (let i = 0; i < 3; i++)
    f.drum([0, 10.797 + 0.307 * i, 0], 0.496 - 0.071 * i, 0.117, oldGold, 0.647 - 0.113 * i, 12);
  f.ell([0, 12.267, 0], [0.143, 0.205, 0.143], amber);
}

// A few courses of the lost arch still project from the far pair of pylons.
function springers(site: Site, z: number) {
  const blocks = new Mason();
  for (const side of [-1, 1]) {
    const n = side < 0 ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const w = 1.841 + 0.768 * i,
        h = 6.314 + 0.553 * i;
      const shift = 0.07 * Math.sin(i * 3.274 + side);
      blocks.block(
        [side * (span - 0.5 * w), h, shift],
        [w, 0.632, 2.006 - shift],
        i % 2 ? rock : chalk,
        0.047,
        [shift * 0.39, 0.026 * i * side, shift * 0.24],
      );
      const x = side * (span - w + 0.29);
      blocks.block([x, h + 0.074, -0.981 + shift], [0.58, 0.314, 0.251], silt, 0.078, [
        0,
        -shift,
        0.035 * i,
      ]);
      if (i < 2) continue;
      site.plants.push({
        kind: "ivy",
        position: [x, h + 0.257, -1.041 + shift + z],
        height: 0.332 + 0.327 * i,
      });
    }
  }
  site.add("moss", mapStone(blocks.finish(), 2.94), [transform([0, 0, z])]);
}

export function thresholds(site: Site) {
  springers(site, gates[2][0]);
  const bronze = new Mason();
  crown(bronze);
  const pair: Float32Array[] = [];
  for (const [z, h] of gates)
    for (const s of [-1, 1]) {
      pair.push(transform([span * s, 0, z], zero, [1, h, 1]));
      for (let j = 0; j < 7; j++) {
        const x = span * s + Math.sin(j) * 1.511;
        site.plants.push({
          kind: "ivy",
          position: [x, 8.567 * h, z + 1.347 * Math.cos(j)],
          height: 1.93 + 0.573 * (j % 5),
        });
      }
    }
  site.add("blocks", pier(), pair);
  site.add("bronze", bronze.finish(), pair);
}
