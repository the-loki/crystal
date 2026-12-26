import { surface, transform, type Vec3 } from "@crystal/geometry";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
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
  runic,
  silt,
  zero,
} from "./masonry.ts";

export const sanctuarySpillway = [23.55, 7.37, 50.1, 4.3];
export const spillways = [
  [21, 3.728, -0.36, 4.4],
  [22, 13.93, 33.7, 6.3],
  sanctuarySpillway,
  [10.1, 8.473, 80.3, 4.1],
  [10.97, 7.933, 28.52, 3.21],
];

function chute(stone: Mason, metal: Mason) {
  stone.block([0, -16.54, 2.27], [5.579, 32.947, 4.52], silt);
  stone.block([0, -1.71, 1.986], [6.337, 2.69, 4.54], rock);
  stone.block([0, -0.57, 1.693], [6.51, 0.738, 4.57], chalk, 0.114);
  stone.block([0, 1.371, 3.417], [5.526, 3.17, 2.153], silt);
  stone.block([0, 3.039, 3.332], [6.711, 0.544, 2.693], rock, 0.087);
  stone.block([0, 3.517, 3.334], [6.049, 0.481, 2.469], chalk, 0.086);
  stone.block([0, 4.125, 3.614], [5.338, 0.896, 1.481], rock, 0.108);
  stone.block([0, 1.234, 2.153], [5.482, 2.834, 0.617], rock);
  metal.block([0, 0.744, 1.785], [4.298, 1.543, 0.259], dark);
  metal.block([0, -0.045, 0.627], [4.456, 0.117, 2.691], patina);
  metal.block([0, -0.226, -0.649], [6.812, 0.275, 0.134], copper);
  diamond(metal, [0, 2.562, -1.597], 0.926, 1.337, patina, copper);
  diamond(metal, [0, 2.581, -1.521], 0.573, 0.796, dark, oldGold);
  diamond(metal, [0, 2.581, -1.453], 0.142, 0.543, runic, oldGold);
  metal.halo([0, 2.544, -1.719], 1.114, 0.066, copper);
  for (const side of [-1, 1]) {
    stone.block([side * 2.619, -14.631, 0], [0.981, 29.253, 1.526], rock);
    stone.block([side * 2.582, 0.59, 0.76], [0.836, 1.21, 3.121], rock, 0.072);
    stone.block([side * 2.533, 1.68, 1.694], [1.119, 3.971, 1.627], chalk, 0.085);
    stone.block([side * 2.533, 3.519, 1.711], [1.241, 0.546, 1.831], silt, 0.069);
    metal.block([side * 2.566, 1.019, -0.214], [1.166, 0.308, 1.656], alloy, 0.064);
    plate(
      metal,
      [
        [side * 1.883, 0.962],
        [side * 2.206, 1.137],
        [side * 3.617, 2.81],
        [side * 3.251, 1.033],
      ],
      1.128,
      1.569,
      patina,
      alloy,
    );
    metal.wire(
      [
        [side * 3.383, 2.741, 1.296],
        [side * 1.886, 1.449, 1.691],
        [0, 2.661, 1.835],
      ],
      0.147,
      oldGold,
    );
    metal.block([side * 0.941, 0.704, 1.564], [0.192, 1.491, 0.116], alloy);
  }
}
function terraces(site: Site) {
  const stairs = new Mason(),
    lip = new Mason();
  stairs.block([0, -13.313, 88.163], [34.103, 27.684, 15.51], silt);
  for (let i = 0; i < 9; i++) {
    const z = 79.18 + i * 0.462;
    stairs.block(
      [0, 0.192 + i * 0.287, z + 2.224],
      [16.314 - i * 0.777, 0.337, 4.676],
      i % 2 ? rock : chalk,
    );
    lip.block([0, 0.313 + i * 0.287, z - 0.124], [16.291 - i * 0.777, 0.062, 0.135], alloy);
  }
  for (const side of [-1, 1]) {
    stairs.block([side * 5.976, 3.762, 90.913], [3.811, 8.664, 9.833], rock);
    for (let i = 0; i < 5; i++) {
      lip.block(
        [side * 5.987, 2.44 + i * 1.23, 88],
        [4.762, 0.149, 4.719],
        i % 2 ? patina : copper,
      );
    }
  }
  site.add("blocks", mapStone(stairs.finish(), 5.23));
  site.add("bronze", lip.finish());
}

function water() {
  const all = new Mason();
  const rng = random(4711);
  // v is flight time. The horizontal component separates the streams
  // while the common acceleration stretches their texture downstream.
  all.add(
    surface(
      33,
      32,
      (u, v): Vec3 => {
        const x = u - 0.5;
        const fold = Math.sin(51 * u + v * 4.5) + 0.71 * Math.cos(29 * u + v * 7.3);
        return [
          x * (0.932 + 0.281 * v) + 0.017 * v * fold,
          -v * v,
          -0.253 - 3.91 * v + (0.023 + 0.102 * v) * fold,
        ];
      },
      [1, 0, 1, 1],
    ),
  );
  for (let i = 0; i < 19; i++) {
    const offset = (i - 9) / 19.8 + rng(-0.011, 0.011);
    const width = rng(0.013, 0.031);
    const wind = offset * 0.43 + rng(-0.076, 0.076);
    const speed = rng(4.14, 5.76);
    const phase = rng(0, 6.28);
    all.add(
      surface(
        2,
        30,
        (u, v): Vec3 => {
          const curl = 0.015 * Math.sin(phase + 7.9 * v);
          const x = offset + (wind + curl) * v;
          const edge = (u - 0.5) * width * (1 + v * 3.3);
          const z = -0.29 - speed * v - 0.171 * v * Math.sin(phase + 5.3 * v);
          return [x + edge, -v * v, z + 0.039 * Math.abs(u - 0.5)];
        },
        [width, phase, speed, 1],
      ),
    );
  }
  return all.finish();
}
export function falls(site: Site) {
  terraces(site);
  const stone = new Mason(),
    metal = new Mason(),
    rng = random(54143);
  chute(stone, metal);
  const mounts: Float32Array[] = [],
    flow: Float32Array[] = [];
  for (const [x, y, z, w] of spillways)
    for (const s of [-1, 1]) {
      const p: Vec3 = [s * x, y, z];
      mounts.push(transform(p, zero, [w / 4.25, (y + 24) / 27, 1]));
      flow.push(transform([s * x, y + 0.065, z - 0.462], zero, [w, y + 22.71, 0.832]));
      for (let j = 0; j < 17; j++) {
        const h = y + (3.746 * (y + 24)) / 27;
        const u = rng(-0.668, 0.668) * w;
        site.plants.push({
          kind: j % 4 ? "ivy" : "fern",
          position: [p[0] + u, h, z + 1.873],
          height: j % 4 ? rng(0.93, 3.481) : rng(0.582, 1.013),
        });
      }
    }
  site.add("blocks", mapStone(stone.finish(), 3.63), mounts);
  site.add("bronze", metal.finish(), mounts);
  // The custom water material uses its two scalars for inverse flight
  // time and phase. Each scaled spillway has the same acceleration.
  const row = site.add("falls", water(), flow);
  for (const [i, jet] of row.instances.entries()) {
    jet.roughness = Math.sqrt(4.905 / jet.model[5]);
    jet.metallic = i / flow.length;
  }
}
