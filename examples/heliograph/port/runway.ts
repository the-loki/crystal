import { type Color, transform } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  coal,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  steel,
} from "../solar/frame.ts";
import { bridge } from "./bridge.ts";
import { local, mount, type Port, signs } from "./site.ts";

export const rangeMarkers = [
  [-38, 15.3, 1],
  [-176, 14.5, 0.873],
] as const;
const red: Color = [1, 0.045, 0.004, 0.1];
const lead: Color = [0.155, 0.692, 1, 0.2];

function channel(port: Port) {
  const d = new Frame();
  d.block([0, -0.292, -98.5], [23.42, 0.416, 175], iron);
  port.add(d.finish(), undefined, { variant: 1603, shadow: false });
  const bases = new Frame();
  bases.hull(
    [
      [-2.36, 0, -147, 10.76, 38],
      [-1.5, 0, -147, 11.63, 38.7],
      [-0.451, 0, -147, 12.55, 39.5],
    ],
    coal,
    0.127,
  );
  for (const s of signs) {
    bases.block([s * 11.881, -0.317, -123.91], [0.627, 0.527, 124.42], concrete);
    bases.block([s * 11.727, -0.049, -123.91], [0.187, 0.101, 123.418], orange);
    bases.block([s * 14.04, -1.012, -175], [5.557, 1.673, 14.68], iron);
    for (let i = 0; i < 6; i++) {
      const z = -118.5 - i * 12.12;
      const x = s * 8.53,
        bottom = Math.min(-4.12, port.ground(x, z)) - 0.678;
      bases.hull(
        [
          [bottom, x, z, 1.15, 2.043],
          [-3.561, x, z, 0.79, 1.554],
          [-1.214, x, z, 2.995, 3.712],
        ],
        concrete,
      );
      bases.block([s * 11.632, -1.416, z], [2.41, 1.951, 1.359], i % 3 ? steel : orange);
    }
  }
  port.add(bases.finish());
}
function guide() {
  const d = new Frame();
  d.hull(
    [
      [-0.29, 0, 0, 1.343, 2.112],
      [0.41, 0, 0, 1.161, 1.956],
      [0.85, 0, 0, 1.033, 1.681],
    ],
    coal,
  );
  d.hull(
    [
      [0.692, 0, 0, 0.823, 1.76],
      [2.371, -0.147, 0, 0.948, 1.508],
      [4.948, 0.169, 0, 0.592, 1.334],
    ],
    ivory,
  );
  d.hull(
    [
      [3.286, 0, 0, 0.711, 1.441],
      [9.82, 1.932, 0, 0.422, 1.007],
      [11.28, 2.062, 0, 0.084, 0.621],
    ],
    iron,
  );
  d.hull(
    [
      [4.19, 0.078, 0, 0.677, 1.298],
      [9.23, 1.42, 0, 0.431, 0.893],
      [10.766, 2.02, 0, 0.24, 0.791],
    ],
    orange,
  );
  d.hull(
    [
      [0.836, 0.36, 0, 0.616, 1.149],
      [3.66, 1.29, 0, 0.263, 1],
      [7.116, 2.03, 0, 0.117, 0.618],
    ],
    steel,
  );
  for (const s of signs) {
    d.block([-0.18, 1.514, 1.634 * s], [1.46, 1.13, 0.261], glass, 0.071);
    d.block([-0.195, 1.479, 1.774 * s], [1.198, 0.781, 0.088], coal, 0.042);
    d.block([-0.247, 1.559, 1.823 * s], [0.852, 0.228, 0.056], amber);
    d.beam([-0.389, 3.922, 1.393 * s], [1.208, 9.21, 0.914 * s], 0.167, 0.157, iron);
    d.beam([-0.335, 4.219, 1.418 * s], [1.121, 8.89, 0.988 * s], 0.086, 0.147, frost);
    d.beam([0.44, 4.06, 1.392 * s], [1.69, 9.085, 0.927 * s], 0.106, 0.154, ivory);
  }
  d.block([1.998, 10.076, 0], [0.398, 0.551, 1.831], ivory, 0.113);
  d.block([2.111, 11.274, 0], [0.227, 0.204, 1.342], red, 0.051);
  return d.finish();
}
function placards() {
  const d = new Frame();
  d.block([0, 0.714, 0], [1.54, 1.578, 3.841], iron, 0.092);
  d.block([0, 1.482, 0], [1.376, 0.178, 3.582], orange);
  d.block([0, 1.141, 1.881], [1.183, 0.462, 0.193], coal);
  d.add(sign("L", 0.319, ivory), [0, 1.124, 1.991]);
  for (const s of signs) {
    d.block([0, 0.902, 1.456 * s], [1.661, 0.416, 0.099], steel);
    d.block([0, 0.384, 1.456 * s], [1.71, 0.237, 0.171], amber);
  }
  return d.finish();
}
function inset() {
  const d = new Frame();
  d.block([0, -0.146, 0], [0.647, 0.186, 1.599], coal, 0.04);
  d.block([0, -0.049, 0], [0.427, 0.054, 1.177], steel, 0.023);
  d.block([0, -0.024, 0], [0.167, 0.038, 0.992], lead, 0.013);
  return d.finish();
}
export function runway(port: Port) {
  channel(port);
  port.add(bridge(), undefined, { range: 743 });
  const edges = rangeMarkers.flatMap(([z, x, k]) =>
    signs.map((s) => ({
      model: transform(local(x * s, -0.065, z), [0, s < 0 ? Math.PI : 0, 0], k),
    })),
  );
  port.add(guide(), edges);
  port.add(
    placards(),
    signs.flatMap((s) => [-18, -66, -131].map((z) => mount(12.044 * s, -0.126, z))),
    { range: 1554 },
  );
  const stations = signs.flatMap((s) =>
    Array.from({ length: 24 }, (_, i) => mount(s * 9.648, 0, -12.3 - i * 7.41)),
  );
  port.add(inset(), stations, { range: 627, shadow: false });
}
