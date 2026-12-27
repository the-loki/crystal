import { transform } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { sign } from "../quarry/sign.ts";
import {
  amber,
  basalt,
  chalk,
  Frame,
  glass,
  ice,
  ink,
  iron,
  midnight,
  saffron,
  sea,
  sides,
  steel,
  zinc,
} from "./paint.ts";
import type { Terminal } from "./terminal.ts";
import { period } from "./traffic.ts";
import type { Yard } from "./yard.ts";

export const condenser = 153;
export function beaconBoxes({ base, bed }: Terminal): Collider[] {
  const h = bed(0, condenser, 62, 53);
  const stack: Collider[] = [];
  const ring = (y: number, top: number, w: number, d = w, z = condenser) => {
    stack.push({ center: base(0, (y + top) / 2, z), size: [w, top - y, d] });
  };
  ring(h, -88, 124, 110);
  ring(-88, -6, 87.8, 79.5);
  ring(-6, 44, 63);
  ring(39.5, 111, 129, 54.8);
  for (const t of sides) ring(39.5, 111, 112, 37.8, condenser + t * 45.7);
  ring(110, 146, 61);
  ring(146, 165, 33.2);
  ring(165, 205, 11.258);
  ring(-58, -29, 51.5, 77.3, 96);
  ring(-4, 16, 28, 96, 83);
  return stack;
}

function plant({ bed }: Terminal) {
  const f = new Frame();
  const h = bed(0, condenser, 62, 53);
  f.hull(
    [
      [h, 0, 0, 61.373, 54.633],
      [h + 15.827, 0, 0, 61.373, 54.633],
      [-103.762, 0, 0, 50.367, 46.634],
      [-84.961, 0, 0, 40.212, 38.318],
      [-57.416, 0, 0, 40.239, 38.118],
    ],
    basalt,
    0.698,
  );
  f.hull(
    [
      [-61.141, 0, 0, 42, 39.478],
      [-16.141, 0, 0, 42, 39.478],
      [-2.28, 0, 0, 29.437, 28.617],
    ],
    sea,
    0.695,
  );
  f.hull(
    [
      [-39.462, 0, 0, 43.372, 39.498],
      [-26.546, 0, 0, 43.274, 39.367],
    ],
    glass,
    0.695,
  );
  f.hull(
    [
      [-26.853, 0, 0, 43.865, 40.119],
      [-22.878, 0, 0, 43.752, 40.221],
    ],
    chalk,
    0.695,
  );
  f.block([0, -44, -55.899], [48.063, 26.117, 72.564], midnight);
  f.block([0, -32.179, -56.116], [50.67, 4.103, 75.215], iron);
  f.block([0, 5.627, -69.937], [24.363, 16.929, 91.767], midnight);
  f.block([0, 13.156, -69.47], [26.837, 3.325, 94.26], chalk);
  for (const s of sides) {
    f.block([s * 12.127, 5.973, -69.814], [1.534, 8.241, 92.262], glass);
    f.block([s * 12.041, 1.314, -69.954], [2.139, 0.886, 93.918], ice);
  }
  f.drum([0, 8.446, 0], 30.561, 24.217, iron, 22.155, 32);
  f.drum([0, 28.766, 0], 19.634, 31.987, steel, 28.821, 32);
  for (let i = 0; i < 6; i++)
    f.drum([0, 16.787 + i * 4.516, 0], 25.362 + i * 1.142, 1.957, sea, 24.867 + i * 1.14, 32);
  return f.finish();
}

function exchanger() {
  const f = new Frame();
  f.drum([0, 48, 0], 29.836, 14.737, midnight, 58.377, 40);
  f.drum([0, 57.533, 0], 61.772, 5.248, chalk, 63.687, 48);
  f.drum([0, 61.572, 0], 62.96, 3.129, iron, 62.856, 48);
  f.drum([0, 74.377, 0], 43.374, 27.881, ink, 43.127, 40);
  f.drum([0, 89.169, 0], 62.07, 5.087, iron, 60.514, 48);
  f.drum([0, 93.562, 0], 63.39, 6.997, sea, 61.376, 48);
  f.drum([0, 97.171, 0], 61.258, 2.347, ice, 61.148, 48);
  f.drum([0, 100.527, 0], 61.15, 5.311, chalk, 54.234, 48);
  f.drum([0, 105.074, 0], 54.191, 4.476, glass, 49.477, 48);
  f.drum([0, 108.664, 0], 49.277, 3.667, sea, 41.729, 48);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    f.beam(
      [28 * Math.cos(a), 36.87, 28 * Math.sin(a)],
      [58 * Math.cos(a), 56.19, 58 * Math.sin(a)],
      3.296,
      4.273,
      chalk,
    );
  }
  return f.finish();
}

function nozzle() {
  const f = new Frame();
  f.drum([0, 127.784, 0], 27.145, 42.723, steel, 13.167, 20);
  f.drum([0, 151.365, 0], 15.903, 13.36, glass, 14.735, 24);
  f.drum([0, 157.817, 0], 16.454, 4.678, saffron, 14.114, 24);
  f.drum([0, 161.617, 0], 14.196, 5.722, midnight, 8.163, 16);
  f.drum([0, 179.823, 0], 5.183, 33.163, zinc, 2.87, 10);
  f.drum([0, 194.514, 0], 4.417, 6.478, ink, 4.04, 10);
  f.drum([0, 200.42, 0], 3.096, 5.681, amber, 2.85, 10);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    f.beam(
      [28.976 * Math.cos(a), 110, 28.976 * Math.sin(a)],
      [13.671 * Math.cos(a), 147.193, 13.671 * Math.sin(a)],
      6.674,
      4.873,
      chalk,
    );
  }
  f.block([0, 123.907, 24.03], [27.823, 19.718, 5.549], midnight);
  f.add(sign("S01", 7.136, [0.874, 0.838, 0.776, 0]), [0, 124, 27.082]);
  return f.finish();
}

function fan() {
  const f = new Frame();
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    f.block(
      [51.166 * Math.cos(a), 0, -51.166 * Math.sin(a)],
      [17.673, 23.175, 1.941],
      i % 3 ? iron : sea,
      0,
      [0, a + 0.406, 0],
    );
    f.block(
      [59.776 * Math.cos(a), 0, -59.776 * Math.sin(a)],
      [2.871, 23.251, 1.977],
      i % 9 ? zinc : saffron,
      0,
      [0, a + 0.411, 0],
    );
  }
  return f.finish();
}

export function beacon(yard: Yard, site: Terminal) {
  const anchor = site.base(0, 0, condenser),
    hub = site.base(0, 74.81, condenser);
  const building = new Frame();
  building.add(plant(site));
  building.add(exchanger());
  building.add(nozzle());
  const rotor = { model: transform(hub) };
  yard.add(building.finish(), [{ model: transform(anchor) }], { kind: 2274 });
  yard.add(fan(), [rotor], { kind: 2275, range: 4621, moving: true, shadow: false });
  return (time: number) => {
    rotor.model.set(transform(hub, [0, ((time % period) * Math.PI * 12) / period, 0]));
  };
}
