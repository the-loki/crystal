import { surface, transform, type Vec3 } from "@crystal/geometry";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
  amber,
  chalk,
  copper,
  curve,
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

function mask(stone: Mason, metal: Mason) {
  stone.ell([0, 17.17, 0.48], [1.65, 2.07, 1.54], chalk, zero, 27);
  plate(
    stone,
    [
      [-1.46, 18.78],
      [-1.234, 16.71],
      [-0.666, 15.85],
      [0, 15.53],
      [0.71, 15.82],
      [1.264, 16.68],
      [1.46, 18.78],
    ],
    1.89,
    1.548,
    chalk,
    rock,
  );
  for (const s of [-1, 1]) {
    plate(
      metal,
      [
        [s * 0.02, 17.38],
        [s * 1.49, 17.92],
        [s * 1.272, 17.417],
        [s * 0.139, 17.123],
      ],
      2.021,
      0.206,
      dark,
      alloy,
      0.094,
    );
    metal.wire(
      [
        [s * 0.224, 17.268, 2.081],
        [s * 0.947, 17.531, 2.062],
        [s * 1.31, 17.722, 2.045],
      ],
      0.059,
      flame,
      7,
    );
    plate(
      stone,
      [
        [s * 0.1, 18.32],
        [s * 1.621, 18.676],
        [s * 1.583, 17.923],
        [s * 0.037, 17.502],
      ],
      2.087,
      0.836,
      rock,
      silt,
    );
    plate(
      stone,
      [
        [s * 0.256, 17.091],
        [s * 1.482, 17.432],
        [s * 0.986, 16.218],
        [s * 0.511, 15.948],
      ],
      2.094,
      0.613,
      chalk,
      silt,
    );
    metal.wire(
      [
        [s * 1.387, 17.394, 2.127],
        [s * 0.831, 16.368, 2.123],
        [s * 0.451, 16.031, 2.113],
      ],
      0.069,
      oldGold,
      6,
    );
    for (let i = 0; i < 4; i++) {
      const x = s * (0.438 + 0.166 * i);
      metal.wire(
        [
          [x, 17.112 + i * 0.043, 2.099],
          [x * 0.731, 16.73 - i * 0.043, 2.119],
        ],
        0.027,
        i === 1 ? runic : copper,
        5,
      );
    }
    stone.ell([s * 1.298, 16.875, 0.094], [0.683, 1.33, 1.076], silt, [0, 0, s * 0.134], 18);
    metal.halo([s * 1.457, 16.017, 0.983], 0.65, 0.127, copper, [0, s * 0.416, 0.113 * s], 28);
    metal.halo([s * 1.456, 16.013, 1.056], 0.518, 0.044, oldGold, [0, s * 0.416, 0.113 * s], 23);
    for (let i = 0; i < 4; i++) {
      const x = s * (1.196 + 0.254 * i),
        y = 1.634 - i * 0.27,
        z = -0.156 - i * 0.393;
      stone.leaf([s * 1.112, 18.06, z], [x, 13.16 + y, z - 0.755], [0, 0, 0.574], 0.391, rock, [
        s * 0.464,
        0,
        -0.221,
      ]);
      metal.trace(
        curve(
          [s * 1.417, 18.216, z + 0.268],
          [x * 1.282, 16.316, z + 0.201],
          [x, 13.192 + y, z - 0.627],
        ),
        0.054,
        copper,
      );
    }
  }
  plate(
    metal,
    [
      [0, 17.813],
      [0.35, 16.644],
      [0, 16.37],
      [-0.35, 16.644],
    ],
    2.293,
    0.473,
    alloy,
    oldGold,
  );
  metal.wire(
    [
      [-0.437, 16.131, 2.019],
      [0, 16.137, 2.161],
      [0.436, 16.133, 2.019],
    ],
    0.048,
    alloy,
    7,
  );
  diamond(metal, [0, 15.981, 2.04], 0.196, 0.273, amber, alloy);
}
function headdress(stone: Mason, metal: Mason) {
  metal.halo([0, 17.12, -1.517], 4.681, 0.197, alloy, [1.571, 0, 0], 69);
  metal.halo([0, 17.12, -1.517], 4.34, 0.078, oldGold, [1.571, 0, 0], 75);
  for (let j = 0; j < 36; j++) {
    const a = (tau * j) / 36;
    const n: Vec3 = [Math.sin(a) * 4.685, Math.cos(a) * 4.685 + 17.12, -1.51];
    metal.block(n, [0.127, j % 3 ? 0.582 : 1.314, 0.244], j % 3 ? patina : oldGold, 0, [0, 0, -a]);
  }
  for (let i = -4; i <= 4; i++) {
    const s = Math.abs(i),
      a = i * 0.391;
    const x = Math.sin(a) * 1.724,
      z = Math.cos(a) * 1.132;
    const tip: Vec3 = [x * 1.832, 24.162 - s * 0.793, z * 1.143 - 1.67];
    const base: Vec3 = [x * 0.696, 17.876, z];
    stone.leaf(base, tip, [0.864, 0, 0.389 * Math.sign(i)], 0.393, rock, [0.092 * x, 0.187, 1.08]);
    metal.trace(
      curve([x, 18.012, z + 1.117], [x * 1.532, 20.17, z + 0.923], tip),
      (t) => 0.092 * (1 - t) + 0.024,
      copper,
      11,
    );
  }
  for (let i = 0; i < 3; i++) {
    const r = 1.984 - 0.18 * i;
    metal.edge([18.258 + 0.297 * i, r, r * 0.876, 0.436], 0.194, i === 1 ? patina : alloy);
    metal.edge([18.337 + 0.291 * i, r + 0.16, r * 0.876 + 0.111, 0.456], 0.057, oldGold);
  }
  diamond(metal, [0, 19.033, 2.268], 0.828, 1.61, patina, copper);
  diamond(metal, [0, 19.283, 2.432], 0.429, 0.842, amber, oldGold);
  diamond(metal, [0, 19.284, 2.511], 0.119, 0.394, flame);
}
function robes(stone: Mason, metal: Mason) {
  stone.shell(
    [
      [0.01, 3.961, 2.421],
      [0.521, 4.271, 2.62],
      [3.579, 3.114, 2.03],
      [8.521, 2.234, 1.84],
      [10.263, 1.84, 1.562],
      [13.923, 3.222, 1.78],
      [14.559, 3.17, 1.461],
      [15.647, 1.247, 1.416],
      [17.085, 1.14, 1.127],
    ],
    rock,
    26,
  );
  stone.add(
    surface(
      124,
      14,
      (u, v) => {
        const a = u * tau,
          waist = Math.sin(v * 1.527);
        const r =
          3.892 - waist * 1.666 + 0.286 * (1 - 0.474 * v) * Math.cos(19 * a + 1.147 * waist);
        return [Math.sin(a) * r, 9.979 * v + 0.316, Math.cos(a) * r * (0.716 + v * 0.124)];
      },
      chalk,
    ),
  );
  for (let j = 0; j < 14; j++) {
    const a = (tau * j) / 14;
    metal.trace(
      curve(
        radial(2.266, 10.224, a),
        radial(2.832, 4.916, a + 0.197),
        radial(3.838, 0.349, a + 0.093),
      ),
      0.071,
      alloy,
      10,
      6,
    );
  }
  for (let i = 0; i < 5; i++) {
    metal.edge(
      [10.44 - 0.188 * i, 2.457 + 0.033 * i, 1.917 + 0.021 * i],
      0.127,
      i % 2 ? alloy : patina,
    );
    metal.edge(
      [15.083 - 0.277 * i, 1.683 + 0.311 * i, 1.747 + 0.198 * i, 0.189, 1.63 + 0.336 * i],
      0.13,
      i % 2 ? copper : oldGold,
      -1.481,
      1.481,
    );
  }
  for (const s of [1, -1]) {
    plate(
      metal,
      [
        [s * 0.176, 10.069],
        [s * 1.611, 10.09],
        [s * 2.188, 0.424],
        [s * 0.38, 1.25],
      ],
      2.427,
      0.708,
      patina,
      copper,
    );
    for (let j = 0; j < 6; j++)
      diamond(
        metal,
        [s * (0.949 + j * 0.061), 8.911 - j * 1.37, 2.469],
        0.239,
        0.541,
        j % 2 ? oldGold : alloy,
      );
  }
  diamond(metal, [0, 11.842, 2.79], 1.401, 2.419, dark, oldGold);
  diamond(metal, [0, 11.842, 2.912], 0.96, 1.677, alloy, copper);
  diamond(metal, [0, 11.805, 3.154], 0.357, 0.987, runic, oldGold);
}
function bowl(stone: Mason, metal: Mason) {
  for (const s of [1, -1]) {
    const shoulder: Vec3 = [s * 3.426, 13.573, 0.563],
      elbow: Vec3 = [s * 3.631, 9.264, 1.51];
    const hand: Vec3 = [s * 1.519, 10.243, 4.239];
    stone.ell(shoulder, [1.58, 2.32, 1.931], rock, [0.042, 0, s * 0.411], 19);
    stone.wire([shoulder, elbow, hand], (t) => 1.18 - 0.39 * t, silt, 17);
    stone.ell(hand, [1.099, 0.67, 1.125], chalk, [0, 0, s * 0.467], 15);
    for (let j = 0; j < 4; j++) {
      const x = s * (1.008 + j * 0.378);
      stone.wire(
        [
          [x, 10.02, 4.423],
          [x, 10.664, 5.193 - j * 0.11],
          [x * 0.89, 11.257, 5.438 - j * 0.149],
        ],
        0.166,
        rock,
        9,
      );
      metal.halo([x, 10.713, 5.187 - j * 0.114], 0.181, 0.054, copper, [-0.34, 0, 0], 15);
      metal.halo(
        [s * (2.63 + 0.156 * j), 9.592 - 0.127 * j, 3.024 - j * 0.246],
        0.971,
        0.089,
        j % 2 ? patina : copper,
        [1.163, -s * 0.511, 0],
        22,
      );
    }
    for (let i = 0; i < 3; i++) {
      metal.edge(
        [13.717 - i * 0.577, 1.719, 1.926, 0.326, 0.21, s * (3.271 + 0.057 * i)],
        0.144,
        i === 1 ? patina : alloy,
      );
    }
    plate(
      metal,
      [
        [s * 3.638, 14.879],
        [s * 5.328, 13.83],
        [s * 3.481, 11.397],
        [s * 2.21, 13.443],
      ],
      2.312,
      1.485,
      patina,
      alloy,
    );
    diamond(metal, [s * 3.568, 13.323, 2.434], 0.661, 1.14, copper, oldGold);
  }
  metal.drum([0, 11.21, 4.316], 1.483, 0.985, alloy, 2.271, 27);
  metal.drum([0, 11.71, 4.316], 2.441, 0.234, patina, 2.511, 27);
  metal.halo([0, 11.822, 4.316], 2.487, 0.078, oldGold, zero, 41);
  metal.ell([0, 12.726, 4.316], [0.816, 1.117, 0.816], flame);
  for (const s of [1, -1])
    metal.halo([0, 12.79, 4.316], 1.374, 0.067, oldGold, [1.386, s * 0.441, s * 0.467]);
}
export function sentinels(site: Site) {
  const stone = new Mason(),
    metal = new Mason(),
    plinth = new Mason();
  robes(stone, metal);
  bowl(stone, metal);
  mask(stone, metal);
  headdress(stone, metal);
  const positions: Float32Array[] = [];
  for (const s of [-1, 1]) {
    const x = s * 18.91;
    positions.push(transform([x, 2.13, 78.71], [0, Math.PI + s * 0.304, 0], 1.097));
    for (const [y, r, height] of [
      [-12.213, 5.881, 28],
      [0.416, 6.773, 1.793],
      [1.511, 6.388, 0.78],
      [1.886, 5.992, 0.467],
    ]) {
      plinth.drum([x, y, 78.71], r, height, rock, r * 0.985, 12);
    }
    for (let j = 0; j < 17; j++) {
      const p = radial(5.482, 2.117, (tau * j) / 17, 78.71);
      site.plants.push({
        kind: j % 2 ? "fern" : "shrub",
        position: [p[0] + x, p[1], p[2]],
        height: 0.61 + (j % 4) * 0.245,
      });
    }
  }
  site.add("blocks", mapStone(plinth.finish(), 3.5));
  site.add("moss", mapStone(stone.finish(), 5.61), positions);
  site.add("bronze", metal.finish(), positions);
}
