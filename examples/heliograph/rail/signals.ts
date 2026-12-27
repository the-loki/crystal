import { transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import { sign } from "../quarry/sign.ts";
import { amber, Frame, ice, iron, sides, steel, zinc } from "./paint.ts";
import { bays, type Terminal } from "./terminal.ts";
import type { run } from "./traffic.ts";
import type { Yard } from "./yard.ts";

function approach(west: boolean) {
  const f = new Frame();
  for (const s of sides) {
    f.add(
      sign(west ? "ORE" : "NX", 3.439, [0.83, 0.789, 0.669, 0]),
      [s * 70.643, 24.39, 0],
      [0, (s * Math.PI) / 2, 0],
    );
    for (const t of sides) {
      f.block([s * 70.612, 24.441, t * 9.444], [0.316, 3.683, 0.356], west ? amber : ice);
      f.block([s * 67.432, 17.124, t * 7.968], [1.416, 0.531, 2.942], steel);
      f.block([s * 67.582, 16.943, t * 7.923], [1.527, 0.426, 2.698], ice);
    }
  }
  return f.finish();
}

function beacons() {
  const f = new Frame();
  f.drum([0, 1.436, 0], 0.984, 3.042, steel, 0.646, 8);
  f.drum([0, 2.697, 0], 1.116, 0.731, zinc, 1.123, 10);
  f.drum([0, 3.758, 0], 0.869, 1.439, [1, 0.068, 0.014, 0.5], 0.83, 10);
  f.drum([0, 4.486, 0], 0.971, 0.237, iron, 0.916, 8);
  return f.finish();
}

function status() {
  const f = new Frame();
  for (const s of sides)
    for (const t of sides) {
      f.block([s * 70.217, 20.964, t * 4.918], [0.353, 0.671, 8.845], [1, 1, 1, 0.5]);
    }
  return f.finish();
}

export function markers(sites: Terminal[]) {
  const [west, east] = sites;
  const poles = [
    west.base(0, 178.674, -114),
    west.base(-252, 106.138, -124),
    west.base(-181, 106.138, -124),
    west.base(179, 109.775, -135),
    west.base(179, 109.775, -113),
    east.base(0, 203.184, 153),
  ];
  for (const s of sides)
    poles.push(west.base(333 * s, 47.422, 0), east.base(s * 350, -0.302, 29.541));
  return poles;
}

export function signals(yard: Yard, sites: Terminal[]) {
  const bars = sites.map(({ base }) => bays.map((x): Instance => ({ model: transform(base(x)) })));
  const poles = markers(sites);
  yard.add(
    beacons(),
    poles.map((p) => ({ model: transform(p) })),
    { kind: 2263, range: 5374, shadow: false },
  );
  for (const [i, site] of sites.entries())
    yard.add(
      approach(site.west),
      bars[i].map(({ model }) => ({ model })),
      { kind: 2261, range: 1794, shadow: false },
    );
  yard.add(status(), bars.flat(), { kind: 2262, moving: true, range: 1431, shadow: false });
  const busy: Vec3 = [1, 0.264, 0.044],
    ready: Vec3 = [0.085, 0.736, 0.498];
  return ({ loading, unloading }: ReturnType<typeof run>) => {
    for (const [i, level] of [loading, unloading].entries())
      for (const light of bars[i]) {
        light.tint = level ? busy : ready;
        light.emissive = level;
      }
  };
}
