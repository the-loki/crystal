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
  radial,
  random,
  rock,
  silt,
  vermilion,
} from "./masonry.ts";

const rad = Math.PI / 180;
const angle = (i: number) => (-38 - 22 * i) * rad;
const mount = (i: number) => transform(radial(17.84, 0, angle(i)), [0, Math.PI + angle(i), 0]);

function pillars(site: Site) {
  const stone = new Mason(),
    wood = new Mason();
  stone.block([0, -10.44, 0], [2.865, 22.34, 2.864], silt);
  stone.block([0, 0.72, 0], [2.58, 0.51, 2.61], rock, 0.073);
  stone.drum([0, 1.17, 0], 1.29, 0.48, chalk, 0.97, 8);
  stone.drum([0, 1.707, 0], 0.949, 0.626, rock, 0.811, 8);
  stone.drum([0, 6.563, 0], 0.81, 0.636, rock, 1.164, 8);
  stone.block([0, 6.941, 0], [2.74, 0.329, 2.631], chalk, 0.076);
  stone.block([0, 7.24, 0], [3.462, 0.451, 3.226], silt, 0.049);
  wood.drum([0, 4.12, 0], 0.748, 4.66, vermilion, 0.648, 12);
  for (const x of [-0.436, 0.436]) {
    wood.wire(
      [
        [x, 2.149, 0.603],
        [x, 4.113, 0.523],
        [x, 5.861, 0.479],
      ],
      0.042,
      copper,
      5,
    );
  }
  for (const h of [2.16, 5.77, 6.19]) {
    wood.drum([0, h, 0], 0.806, 0.229, patina, 0.816, 12);
    wood.drum([0, h + 0.09, 0], 0.832, 0.06, oldGold, 0.832, 12);
  }
  for (const s of [-1, 1]) {
    wood.block([s * 0.93, 6.79, 1.37], [0.42, 0.829, 1.776], vermilion, 0.047);
    wood.block([s * 0.93, 6.795, 2.26], [0.292, 0.616, 0.076], patina);
    diamond(wood, [s * 0.93, 6.79, 2.325], 0.136, 0.245, copper, oldGold);
    wood.block([s * 0.93, 6.953, 1.948], [0.535, 0.271, 0.392], copper);
    wood.block([s * 0.93, 7.39, 1.374], [1.813, 0.573, 0.426], alloy);
    wood.block([s * 0.93, 7.879, 0.421], [0.817, 0.783, 4.13], vermilion);
    wood.block([s * 0.93, 8.329, -0.41], [0.549, 2.347, 0.624], patina);
  }
  diamond(wood, [0, 5.033, 0.736], 0.392, 0.713, patina, copper);
  diamond(wood, [0, 5.033, 0.814], 0.14, 0.37, amber, oldGold);
  const poses = [0, 1, 2, 3, 4].map(mount);
  site.add("blocks", mapStone(stone.finish(), 2.913), poses);
  site.add("bronze", wood.finish(), poses);
}

function arcade(site: Site) {
  const bay = new Mason();
  bay.block([0, 7.46, 0.052], [6.419, 0.627, 1.73], vermilion);
  bay.block([0, 7.15, 0.832], [6.392, 0.163, 0.412], alloy);
  bay.block([0, 6.79, 0.428], [6.36, 0.723, 0.327], dark);
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.392;
    bay.block([x, 6.805, 0.624], [0.19, 0.547, 0.107], i % 4 ? [0.451, 0.152, 0.028, 0.7] : patina);
  }
  bay.block([0, 6.412, 0.691], [5.849, 0.161, 0.314], copper);
  for (const s of [-1, 1]) {
    plate(
      bay,
      [
        [s * 0.619, 6.49],
        [s * 2.978, 6.498],
        [s * 2.814, 4.462],
        [s * 2.173, 5.628],
      ],
      0.746,
      0.66,
      vermilion,
      patina,
    );
    bay.wire(
      [
        [s * 0.627, 6.39, 0.757],
        [s * 2.153, 5.601, 0.753],
        [s * 2.861, 4.421, 0.761],
      ],
      0.072,
      alloy,
    );
    bay.wire(
      [
        [s * 0.813, 6.402, 0.223],
        [s * 0.813, 4.913, 0.223],
      ],
      0.043,
      alloy,
    );
    bay.drum([s * 0.813, 5.51, 0.223], 0.309, 0.622, [0.601, 0.141, 0.026, 0.7], 0.316, 8);
    for (let i = 0; i < 6; i++) {
      const ring = radial(0.309, 0, (Math.PI * i) / 3);
      bay.wire(
        [
          [s * 0.813 + ring[0], 5.196, 0.223 + ring[2]],
          [s * 0.813 + ring[0], 5.864, 0.223 + ring[2]],
        ],
        0.027,
        patina,
        4,
      );
    }
    bay.drum([s * 0.813, 5.46, 0.223], 0.317, 0.041, copper, 0.32, 8);
    for (const y of [5.188, 5.868]) bay.drum([s * 0.813, y, 0.223], 0.396, 0.137, copper, 0.323, 8);
    bay.drum([s * 0.813, 4.94, 0.223], 0.092, 0.35, vermilion, 0.157, 6);
  }
  const poses = [0.5, 1.5, 2.5, 3.5].map(mount);
  site.add("bronze", bay.finish(), poses);
}

// A continuous course across the bays avoids overlaps where the roof turns.
function canopy(site: Site, fit: Mason) {
  const edge = (u: number, v: number): Vec3 => {
    const lift = 1.462 * (2 * u - 1) ** 10;
    return radial(
      12.93 + 6.17 * v,
      7.83 + 2.461 * v ** 1.84 + lift * (1 - 0.67 * v),
      angle(-0.24 + 4.52 * u),
    );
  };
  const tiles = new Mason();
  tiles.add(surface(46, 8, edge, [0.063, 0.101, 0.138, 1]));
  tiles.add(
    surface(
      46,
      1,
      (u, v) => {
        const [x, y, z] = edge(u, 1);
        return [x, v ? y : 7.71, z];
      },
      [0.071, 0.072, 0.053, 1],
    ),
  );
  site.add("roof", tiles.finish());
  for (const r of [14.15, 16.54, 18.93])
    fit.trace(
      (u) => radial(r, 7.695, angle(-0.24 + 4.52 * u)),
      r > 18 ? 0.286 : 0.161,
      r > 18 ? alloy : vermilion,
      46,
    );

  fit.trace((t) => edge(t, 0), 0.194, patina, 56);
  fit.trace((t) => edge(t, 1), 0.238, alloy, 56);
  for (const t of [0, 1]) fit.trace((v) => edge(t, v), 0.138, copper);
  for (let j = 0; j <= 40; j++) {
    const t = j / 40;
    const [x, y, z] = edge(t, 0);
    fit.wire(
      [
        [1.41 * x, 7.743, 1.41 * z],
        [1.096 * x, y - 0.294, 1.096 * z],
        [x, y, z],
      ],
      0.128,
      j % 4 ? alloy : vermilion,
      5,
    );
  }
  const rng = random(4229);
  for (let j = 0; j < 34; j++) {
    const p = edge(rng(0.021, 0.989), 0);
    site.plants.push({ kind: "ivy", position: p, height: rng(0.86, 3.8) });
  }
}

function screens(site: Site, fit: Mason) {
  const wall = surface(24, 1, (u, v) => radial(19.79, -22.5 + 31.81 * v, angle(2 * u)), silt);
  for (const i of [0.5, 1.5]) {
    const place = (x: number, y: number, r: number): Vec3 => {
      const [a, , c] = radial(r, y, angle(i));
      return [a + Math.cos(angle(i)) * x, y, c - Math.sin(angle(i)) * x];
    };
    const yaw: Vec3 = [0, angle(i), 0];
    for (const x of [-1.486, 0, 1.486]) {
      const apex = place(x, 3.448, 18.463);
      const rails = [
        place(x, 2.426, 18.478),
        place(x + 0.673, 3.442, 18.478),
        place(x, 4.464, 18.478),
        place(x - 0.673, 3.442, 18.478),
        place(x, 2.426, 18.478),
      ];
      fit.wire(rails, 0.082, copper, 5);
      fit.block(apex, [0.481, 0.617, 0.364], alloy, 0, [0, angle(i), Math.PI / 4]);
    }
    fit.block(place(0, 3.47, 19.117), [6.91, 4.993, 0.477], dark, 0, yaw);
    for (let j = -4; j <= 4; j++) {
      const x = 0.739 * j;
      fit.block(
        place(x, 3.334, 18.824),
        [0.521, 4.118, 0.146],
        j % 2 ? [0.426, 0.111, 0.026, 0.7] : vermilion,
        0,
        yaw,
      );
      fit.block(place(x, 3.297, 18.716), [0.095, 4.286, 0.081], alloy, 0, yaw);
    }
    for (const y of [1.99, 2.17, 4.048, 5.136])
      fit.block(place(0, y, 18.641), [7.16, 0.084, 0.237], patina, 0, yaw);
  }
  site.add("blocks", mapStone(wall, 3.62));
}

export function cloister(site: Site) {
  pillars(site);
  arcade(site);
  const fit = new Mason();
  canopy(site, fit);
  screens(site, fit);
  site.add("bronze", fit.finish());
}
