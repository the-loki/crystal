import { transform, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  axial,
  Frame,
  ink,
  iron,
  oxblood,
  saffron,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import type { Terminal } from "./terminal.ts";
import { period } from "./traffic.ts";
import type { Yard } from "./yard.ts";

const drums = sides.flatMap((s) => sides.map((t) => ({ s, t, x: s * 62.84, z: -114 + t * 28 })));

export function cableBoxes({ base }: Terminal): Collider[] {
  return drums.map(({ x, z }) => ({ center: base(x, 25, z), size: [16.416, 61, 15.66] }));
}

function cableRace() {
  const f = new Frame();
  for (const { s, t, x, z } of drums) {
    for (const offset of [-1.64, 1.64]) {
      const cable: Vec3[] = [[x, -1, z + offset]];
      for (let j = 0; j <= 24; j++) {
        const a = (j * Math.PI) / 24;
        cable.push([s * (34 + 28.84 * Math.cos(a)), 139 + 28.84 * Math.sin(a), z + offset]);
      }
      cable.push([5.16 * s, 77, z + offset]);
      f.pipe(cable, 0.629, steel, 7);
    }
    f.drum([s * 34, 139, z + t * 6.6], 5.966, 2.73, ink, 5.966, 16, axial);
    f.drum([s * 34, 139, z + t * 7.986], 2.413, 1.102, wine, 2.413, 8, axial);
    for (let n = 0; n < 8; n++) {
      const q = (n * Math.PI) / 4;
      f.drum(
        [s * 34 + 3.953 * Math.cos(q), 139 + 3.953 * Math.sin(q), z + t * 8.131],
        0.616,
        1.073,
        zinc,
        0.616,
        6,
        axial,
      );
    }
    for (const d of sides) {
      f.block([x + d * 7.112, 24.983, z], [1.367, 60.217, 5.889], steel);
      f.block([x + d * 7.071, 24.096, z + t * 2.845], [1.072, 55.165, 1.516], zinc);
      f.block([x + d * 6.924, 83.524, z], [3.856, 5.248, 5.276], iron);
    }
    f.block([x, 84.222, z], [16.345, 4.856, 10.443], steel);
    f.block([x, 85.67, z + 5.078 * t], [15.191, 1.671, 2.071], saffron);
    f.block([x, 53.367, z], [15.937, 4.113, 10.928], ink);
    f.block([x, -2.332, z], [15.937, 3.28, 12.714], ink);
  }
  return f.finish();
}

function weights() {
  const f = new Frame();
  f.hull(
    [
      [-7.814, 0, 0, 4.643, 3.116],
      [-5.993, 0, 0, 6.472, 4.185],
      [4.897, 0, 0, 6.472, 4.185],
      [7.736, 0, 0, 4.384, 3.427],
    ],
    steel,
  );
  for (const s of sides) {
    f.block([s * 5.766, 0, 0], [1.775, 12.876, 9.073], saffron);
    f.block([0, 4.713, s * 4.153], [11.898, 1.312, 0.648], iron);
    f.block([0, 4.811, s * 4.397], [4.968, 0.763, 0.414], amber);
    for (let j = 0; j < 5; j++)
      f.block([0, -4.686 + j * 1.957, s * 4.223], [9.456, 1.409, 1.134], j === 2 ? wine : iron);
  }
  return f.finish();
}

function hoist() {
  const f = new Frame();
  for (const s of sides) {
    const z = -114 + s * 33.477;
    const turn: Vec3 = [0, s > 0 ? 0 : Math.PI, 0];
    f.block([0, 68.734, z], [64.786, 23.193, 5.277], ink);
    f.block([0, 68.426, z + s * 2.567], [60.256, 18.938, 1.764], oxblood);
    f.add(sign("ORE-04", 8.418, [0.831, 0.766, 0.598, 0]), [0, 68.836, z + s * 3.817], turn);
    for (let i = 0; i < 8; i++)
      for (const d of sides) {
        f.block([d * (34.518 + 5.072 * i), 69.101, z + s * 1.213], [0.849, 9.741, 1.909], iron);
      }
    const m = -114 + s * 18.427;
    f.beam([s * 65, -0.243, m], [s * 12, 51.222, m], 5.941, 6.121, steel);
    f.beam([s * 12, -0.243, m], [s * 65, 51.222, m], 4.652, 4.768, oxblood);
    f.beam([-73.264, 1.83, m], [73.264, 1.83, m], 6.424, 4.791, zinc);
    f.beam([-73.264, 52.133, m], [73.264, 52.133, m], 5.973, 4.791, iron);
    f.block([0, 121.017, -114 + s * 14.226], [11.6, 63.587, 4.878], ink);
    f.block([0, 122.191, -114 + s * 16.971], [1.883, 54.793, 1.472], saffron);
    f.block([0, 162.474, -114 + s * 15.118], [13.721, 14.446, 3.146], steel);
    f.block([0, 162.912, -114 + s * 16.72], [9.117, 3.47, 1.187], amber);
    for (const t of sides)
      f.block([8.314 * t, 107.378, -114 + s * 10.72], [4.171, 92.964, 10.31], wine);
  }
  return f.finish();
}

export function cables(yard: Yard, site: Terminal) {
  const fixed = [{ model: transform(site.base()) }];
  const parts = drums.map(({ x, z }) => ({ model: transform(site.base(x, 25, z)) }));
  yard.add(hoist(), fixed, { kind: 2257, range: 7810 });
  yard.add(cableRace(), fixed, { kind: 2257, range: 4620, shadow: false });
  yard.add(weights(), parts, { kind: 2256, range: 3700, moving: true, shadow: false });
  return (time: number) => {
    const angle = 0.562 * Math.sin(0.56 + ((time % period) * 22 * Math.PI) / period);
    const y = site.base()[1] + 25;
    for (const [i, { s }] of drums.entries()) parts[i].model[13] = y + angle * 28.84 * s;
    return angle;
  };
}
