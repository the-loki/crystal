import { transform } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import {
  amber,
  axial,
  basalt,
  chalk,
  Frame,
  glass,
  iron,
  oxblood,
  saffron,
  sand,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import { cableBoxes, cables } from "./ropes.ts";
import type { Terminal } from "./terminal.ts";
import type { Yard } from "./yard.ts";

const spine = -114;
const axles = sides.flatMap((s) => sides.map((t) => ({ x: s * 34, y: 139, z: spine + t * 28 })));

export function headframeBoxes(site: Terminal): Collider[] {
  const { base, bed } = site;
  const out: Collider[] = [
    { center: base(0, 39.3, 0), size: [679, 15.012, 13.57] },
    { center: base(0, 43.197, -61.421), size: [33.882, 24, 141.99] },
    { center: base(0, -9.87, spine), size: [182, 18.61, 78.726] },
    { center: base(0, 69.33, spine), size: [177.7, 31.46, 75.48] },
    { center: base(0, 140, spine), size: [134.82, 63.62, 73.6] },
  ];
  const central = bed(0, spine, 14, 15);
  out.push({ center: base(0, (central + 178) * 0.5, spine), size: [28, 178 - central, 36.1] });
  for (const s of sides) {
    const h = bed(s * 66, spine, 23, 24);
    out.push({ center: base(s * 63, (h + 55) * 0.5, spine), size: [49, 55 - h, 53] });
    out.push({ center: base(s * 39, 98, spine), size: [48, 38, 58] });
  }
  for (const s of sides) {
    out.push({ center: base(0, 26, spine + s * 18.427), size: [84, 57, 7.2] });
    out.push({ center: base(0, 97, spine + s * 28), size: [17, 29, 7.5] });
  }
  out.push(...cableBoxes(site));
  return out;
}

function frame(site: Terminal) {
  const f = new Frame();
  const h = site.bed(0, spine, 14, 15);
  f.hull(
    [
      [h, 0, spine, 13.619, 14.481],
      [145, 0, spine, 12.47, 14.69],
      [174.321, 0, spine, 9.31, 12.54],
    ],
    steel,
  );
  f.block([0, 165.114, spine], [21.834, 16.488, 28.971], wine);
  f.block([0, 176.813, spine], [18.164, 3.711, 25.05], chalk);
  for (const s of sides) {
    const low = site.bed(s * 66, spine, 23, 24);
    f.hull(
      [
        [low, s * 66, spine, 22.271, 23.46],
        [-24, s * 66, spine, 17.13, 21.87],
        [-6, s * 66, spine, 17.119, 21.144],
        [43, s * 58, spine, 13.671, 17.307],
        [60, s * 57, spine, 18.094, 22.042],
      ],
      sand,
    );
    f.block([s * 66, -19.48, spine], [39.61, 12.575, 48.723], basalt);
    f.hull(
      [
        [78, s * 42, spine, 19.14, 20.521],
        [114, s * 33, spine, 14.361, 15.164],
        [145, s * 34, spine, 11.721, 12.432],
      ],
      oxblood,
    );
    f.block([s * 34, 136.57, spine], [30.884, 22.614, 36.34], wine);
    f.drum([s * 34, 139, spine], 6.647, 68.777, zinc, 6.647, 16, axial);
  }
  f.hull(
    [
      [-19.137, 0, spine, 79.522, 29.676],
      [-11.784, 0, spine, 90.42, 39.329],
      [-1.894, 0, spine, 90.42, 39.329],
    ],
    iron,
  );
  f.block([0, -5.096, spine], [181.973, 3.688, 79.132], saffron);
  f.hull(
    [
      [54.13, 0, spine, 73.673, 26.079],
      [63.79, 0, spine, 86.815, 33.966],
      [78.21, 0, spine, 86.806, 33.411],
      [83.14, 0, spine, 78.213, 28.119],
    ],
    wine,
  );
  f.hull(
    [
      [65.162, 0, spine, 87.113, 34.233],
      [73.479, 0, spine, 88.432, 34.453],
    ],
    glass,
  );
  f.hull(
    [
      [73.282, 0, spine, 88.687, 35.052],
      [76.445, 0, spine, 88.735, 35.117],
    ],
    chalk,
  );
  return f.finish();
}

function crown() {
  const f = new Frame();
  f.hoop(24.473, 3.796, 0, 6.417, wine, 48);
  f.hoop(27.072, 1.323, 0, 6.837, saffron, 48);
  f.hoop(24.112, 1.612, 0, 7.041, steel, 48);
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI * i) / 8;
    const x = Math.cos(a),
      y = Math.sin(a);
    f.beam([5.6 * x, 5.6 * y, 0], [25.761 * x, 25.761 * y, 0], 2.53, 2.077, i % 2 ? iron : oxblood);
    f.block([24.477 * x, 24.477 * y, 0], [5.161, 3.524, 4.719], wine, 0, [0, 0, a]);
  }
  f.hoop(6.281, 3.267, 0, 8.538, wine, 24);
  f.hoop(6.17, 1.813, 0, 9.437, saffron, 24);
  return f.finish();
}

function belt() {
  const f = new Frame();
  f.block([0, 34.143, 0], [673, 4.98, 12.843], steel);
  f.block([0, 40.376, 0], [674.39, 8.751, 7.246], iron);
  f.block([0, 45.621, 0], [675, 2.333, 13.337], oxblood);
  f.block([0, 46.719, 0], [676.923, 1.461, 12.846], chalk);
  for (const s of sides)
    for (let i = 0; i < 42; i++) {
      const x = i * 16 - 328;
      f.beam([x - 7.981, 34, s * 5.98], [x + 7.988, 45.874, s * 5.98], 1.021, 1.487, wine);
      f.block([x - 8, 39.98, s * 5.97], [1.134, 11.017, 1.344], steel);
    }
  f.hull(
    [
      [31.637, 0, -61, 12.671, 64.866],
      [36.447, 0, -61, 16.166, 69.181],
      [48.512, 0, -61, 16.199, 69.441],
      [54.221, 0, -61, 13.569, 67.313],
    ],
    saffron,
  );
  for (const s of sides) {
    f.block([s * 16.188, 42.287, -61], [0.833, 6.017, 125.114], steel);
    f.block([s * 16.575, 42.267, -61], [0.68, 1.231, 123.817], amber);
  }
  f.block([0, 47.188, 7.955], [19.602, 11.218, 2.047], steel);
  return f.finish();
}

export function headframe(yard: Yard, site: Terminal) {
  const items = [{ model: transform(site.base()) }];
  yard.add(frame(site), items, { kind: 2254 });
  yard.add(belt(), items, { kind: 2254 });
  const wheels = axles.map(() => ({ model: transform() }));
  yard.add(crown(), wheels, { kind: 2255, moving: true, range: 12268, shadow: false });
  const move = cables(yard, site);
  return (time: number) => {
    const angle = move(time);
    for (const [i, { x, y, z }] of axles.entries()) {
      wheels[i].model.set(transform(site.base(x, y, z), [0, 0, angle]));
    }
  };
}
