import { transform, type Vec3 } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  basalt,
  chalk,
  Frame,
  glass,
  ink,
  iron,
  oxblood,
  saffron,
  sand,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import type { Terminal } from "./terminal.ts";
import type { Yard } from "./yard.ts";

const bins = [-252, -181];
const service = -124;

function route({ bed }: Terminal) {
  const low = bed(424, service, 34, 37);
  const level = (x: number) => 69 - ((69 - low - 28) * (x - 181)) / 243;
  const legs = [255, 323, 381].map((x) => ({ x, foot: bed(x, service, 11, 10) }));
  return { low, level, legs };
}

export function feedBoxes(site: Terminal): Collider[] {
  const { base, bed } = site;
  const { low, level, legs } = route(site);
  const floor = bed(170, service, 32, 36);
  const out: Collider[] = [
    { center: base(-132, 71.355, service), size: [244, 16.967, 19.41] },
    { center: base(-216, 99, service), size: [95, 15.799, 13.827] },
    { center: base(116, 72.482, service), size: [119, 19.051, 23.261] },
    { center: base(170, (floor + 112) / 2, service), size: [73.312, 112 - floor, 72.61] },
    { center: base(424, low + 16.544, service), size: [69, 36.5, 73] },
  ];
  for (const x of bins) {
    const h = bed(x, service, 31, 31);
    out.push({ center: base(x, (h + 102) / 2, service), size: [62.247, 102 - h, 62.29] });
  }
  for (const { x, foot } of legs)
    out.push({
      center: base(x, (foot + level(x)) / 2, service),
      size: [19.83, level(x) - foot, 18.66],
    });
  for (let x = 199; x < 400; x += 18) {
    const a = level(x),
      b = level(x + 18);
    out.push({ center: base(x + 9, (a + b) / 2, service), size: [18.2, 17.436 + a - b, 23.497] });
  }
  return out;
}

function storage({ bed }: Terminal) {
  const f = new Frame();
  for (const [i, x] of bins.entries()) {
    const h = bed(x, service, 31, 31);
    f.hull(
      [
        [h, x, service, 28.779, 28.779],
        [-39.239, x, service, 27.061, 27.066],
        [-28.516, x, service, 20.548, 20.548],
      ],
      basalt,
      0.621,
    );
    f.drum([x, -26, service], 19.324, 14.21, iron, 22.835, 24);
    f.drum([x, -14.124, service], 20.31, 9.961, wine, 27.879, 24);
    f.drum([x, 33.642, service], 27.79, 85.723, sand, 27.79, 32);
    f.drum([x, 39.934, service], 28.067, 23.414, i ? wine : oxblood, 28.067, 32);
    f.drum([x, 81.721, service], 27.921, 12.624, chalk, 13.248, 32);
    f.drum([x, 93.08, service], 13.621, 12.421, iron, 11.024, 24);
    for (const y of [-8.671, 24.395, 55.111, 76.197])
      f.drum([x, y, service], 28.671, 1.916, steel, 28.671, 32);
    for (const t of sides) {
      f.block([x, 39.811, service + t * 27.135], [18.193, 16.745, 2.671], ink);
      f.add(
        sign(i ? "02" : "01", 9.168, [0.91, 0.841, 0.703, 0]),
        [x, 39.994, service + t * 28.862],
        [0, t < 0 ? Math.PI : 0, 0],
      );
      f.pipe(
        [
          [x + t * 23.872, -30.42, service + 8.36],
          [x + t * 30.291, -19.844, service + 7.032],
          [x + t * 30.291, 72.862, service + 7.032],
          [x + t * 17.912, 85.391, service + 4.582],
          [x + t * 7.179, 87.246, service],
        ],
        1.361,
        zinc,
        8,
      );
    }
  }
  f.block([-216, 99.321, service], [91.742, 8.168, 12.754], steel);
  f.block([-216, 104.725, service], [94.672, 3.039, 13.433], saffron);
  f.block([-132, 71.844, service], [242.682, 13.17, 18.617], iron);
  for (const s of sides)
    f.block([-132, 72.391, service + s * 9.333], [242.231, 1.032, 0.721], saffron);
  return f.finish();
}

function receiver({ bed }: Terminal) {
  const f = new Frame();
  const x = 170;
  const h = bed(x, service, 32, 36);
  f.hull(
    [
      [h, x, service, 33.771, 34.521],
      [h + 17, x, service, 32.661, 34.524],
      [-17, x, service, 24.417, 21.837],
      [28, x, service, 25.128, 21.226],
      [48, x, service, 32.163, 30.342],
    ],
    sand,
  );
  f.block([x, 46.142, service], [67.237, 8.672, 66.42], iron);
  f.hull(
    [
      [49, x, service, 31.357, 31.357],
      [78, x, service, 31.357, 31.357],
      [87, x, service, 26.876, 25.24],
    ],
    oxblood,
  );
  f.hull(
    [
      [65, x, service, 31.871, 31.871],
      [72, x, service, 32.137, 32.137],
    ],
    glass,
  );
  f.hull(
    [
      [72, x, service, 33.528, 33.528],
      [74, x, service, 33.638, 33.638],
    ],
    chalk,
  );
  f.block([x, 89.034, service], [43.417, 8.227, 40.821], steel);
  for (const s of sides) {
    f.drum([x + 9, 99.366, service + s * 11], 8.412, 17, saffron, 6.101, 12);
    f.drum([x + 9, 108.312, service + s * 11], 6.409, 3.081, ink, 6.409, 12);
    f.block([x, 55.246, service + s * 31.436], [36.16, 4.85, 2.751], steel);
    f.block([x, 55.712, service + s * 32.855], [31.712, 1.063, 0.772], amber);
  }
  f.block([116, 72.847, service], [117.421, 16.322, 21.746], iron);
  return f;
}

function conveyor(site: Terminal) {
  const f = receiver(site);
  const { low, level, legs } = route(site);
  f.hull(
    [
      [low, 424, service, 33.561, 35.064],
      [low + 20, 424, service, 32.161, 34.362],
      [low + 31, 424, service, 27.138, 28.244],
    ],
    basalt,
  );
  f.block([424, low + 29, service], [55.441, 7.335, 62.338], iron);
  for (const { x, foot } of legs) {
    f.hull(
      [
        [foot, x, service, 9.643, 8.957],
        [foot + 3, x, service, 9.631, 8.927],
        [level(x) - 10, x, service, 5.927, 5.113],
        [level(x), x, service, 8.764, 8.573],
      ],
      sand,
    );
  }
  const p = (x: number, y = 0, z = 0): Vec3 => [x, level(x) + y, service + z];
  f.beam(p(183, -4), p(424, -4), 21.768, 4.18, oxblood);
  f.beam(p(183, 2), p(424, 2), 14.475, 8.961, iron);
  f.beam(p(183, 6.634), p(424, 6.634), 20.931, 1.661, chalk);
  for (const s of sides) {
    for (let x = 187; x < 420; x += 12) {
      f.beam(p(x, -5, s * 9.921), p(x + 11.86, 6.829, s * 9.921), 1.276, 1.366, wine);
      f.beam(p(x, 6.743, s * 9.941), p(x + 11.85, -5, s * 9.941), 0.996, 1.014, steel);
    }
  }
  return f.finish();
}

export function feed(yard: Yard, site: Terminal) {
  const items = [{ model: transform(site.base()) }];
  yard.add(storage(site), items, { kind: 2258 });
  yard.add(conveyor(site), items, { kind: 2259 });
}
