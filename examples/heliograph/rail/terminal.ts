import { transform, type Vec3 } from "@crystal/geometry";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import type { railSites } from "./line.ts";
import {
  amber,
  basalt,
  chalk,
  Frame,
  iron,
  midnight,
  oxblood,
  sand,
  sea,
  sides,
  steel,
  wine,
  zinc,
} from "./paint.ts";
import { cars, pitch } from "./traffic.ts";
import type { Yard } from "./yard.ts";

type Station = (typeof railSites)[number];
export const bays = [-272, -112, 112, 272] as const;
export const slots = cars.flatMap((k, i) =>
  k === "ore" ? [((cars.length - 1) / 2 - i) * pitch] : [],
);

export function terminal(station: Station, heightAt: HeightAt) {
  const [x, y, z] = station.position;
  const west = station.id === "west-cut";
  const base = (i = 0, j = 0, k = 0): Vec3 => [x + i, y + j, z + k];
  function bed(i: number, k: number, w: number, d: number) {
    let h = heightAt(x + i, z + k);
    for (const a of sides)
      for (const b of sides) h = Math.min(h, heightAt(x + i + a * w, z + k + b * d));
    if (!Number.isFinite(h)) throw RangeError("Invalid terminal foundation");
    return Math.min(-16, h - y - 4);
  }
  const half = west ? 28.69 : 37.15;
  const floor = west ? -5.57 : -9.18;
  const rail = west ? 18.44 : 21.04;
  const pylons = bays.flatMap((c) =>
    sides.flatMap((t) =>
      sides.map((s) => {
        const x = c + t * 64,
          z = s * rail;
        return { x, z, foot: bed(x, z, 10.4, 9.8) };
      }),
    ),
  );
  const main = west ? wine : sea;
  const dark = west ? oxblood : midnight;

  return { base, bed, pylons, half, floor, rail, west, main, dark };
}
export type Terminal = ReturnType<typeof terminal>;

export function terminalBoxes({ base, half, floor, pylons }: Terminal): Collider[] {
  const out: Collider[] = [];
  for (const s of sides)
    out.push({
      center: base(0, (floor + 1.19) / 2, (s * (half + 7.53)) / 2),
      size: [716, 1.25 - floor, half - 7.53],
    });
  for (const { x, z, foot } of pylons)
    out.push({ center: base(x, (foot + 21) * 0.5, z), size: [19.906, 21 - foot, 19.052] });
  for (const x of bays) out.push({ center: base(x, 23.981, 0), size: [141.484, 16.68, 48.9] });
  for (const x of slots) out.push({ center: base(x, 14.47, 0), size: [13.484, 6.468, 13.572] });
  return out;
}

function platform(f: Frame, site: Terminal) {
  const { half, rail, floor, main, dark, west, pylons } = site;
  for (const s of sides) {
    const d = (half - 7.559) / 2,
      z = s * (7.559 + d);
    f.hull(
      [
        [floor, 0, z, 349.88, d - 2.771],
        [floor + 1.714, 0, z, 354.03, d],
        [-1.427, 0, z, 356.87, d],
      ],
      dark,
      0.43,
    );
    f.block([0, -0.895, z], [714.833, 1.256, 2 * d + 0.16], iron);
    f.block([0, -1.491, s * half], [712, 0.967, 0.465], chalk);
    f.block([0, -0.212, s * (half - 1.529)], [711, 0.491, 0.587], main);
    f.block([0, -0.257, s * 10.96], [698, 0.061, 0.399], chalk);
    if (!west) f.block([0, -5.572, s * half], [695, 2.858, 0.28], midnight);
  }
  for (const { x, z, foot } of pylons) {
    f.hull(
      [
        [foot, x, z, 9.982, 9.519],
        [foot + 9.626, x, z, 9.98, 9.51],
        [foot + 16.31, x, z, 7.326, 7.338],
        [floor - 19, x, z, 5.758, 5.14],
        [floor - 5.413, x, z, 8.271, 7.447],
        [floor + 0.642, x, z, 8.263, 7.514],
      ],
      west ? sand : basalt,
    );
    f.block([x, floor - 4.063, z], [16.844, 1.133, 15.071], main);
    f.hull(
      [
        [-0.857, x, z, 7.184, 5.716],
        [2.861, x, z, 7.165, 5.707],
        [11.481, x, z, 4.366, 4.776],
        [18.681, x, z, 6.413, 5.134],
      ],
      main,
    );
    f.block([x, 2.631, z], [14.481, 1.177, 11.712], steel);
  }
  for (const c of bays)
    for (const t of sides) {
      const x = c + t * 64;
      f.block([x, -5.413, 0], [8.963, 4.817, rail * 2], steel);
      f.block([x, 17.556, 0], [9.386, 4.431, rail * 2], dark);
    }
}

function casing(site: Terminal) {
  const f = new Frame();
  const { dark, main, west } = site;
  f.hull(
    [
      [17.461, 0, 0, 65.17, 11.467],
      [21.334, 0, 0, 68.915, 19.261],
      [26.71, 0, 0, 68.869, 19.38],
    ],
    dark,
  );
  f.hull(
    [
      [22.881, 0, 0, 69.651, 20.131],
      [28.732, 0, 0, 69.578, 20.181],
      [31.673, 0, 0, 66.202, 16.206],
    ],
    west ? main : chalk,
  );
  f.block([0, 31.711, 0], [130.33, 0.541, 30.66], iron);
  for (const s of sides) {
    f.block([0, 22.799, s * 20.117], [129.962, 0.842, 1.281], steel);
    f.block([0, 27.381, s * 20.146], [126.761, 1.422, 0.276], west ? chalk : main);
    f.block([0, 19.312, s * 17.744], [123.921, 0.512, 1.433], zinc);
  }
  return f.finish();
}

function apron() {
  const f = new Frame();
  f.block([0, 17.119, 0], [13.482, 2.572, 13.241], steel);
  for (const s of sides) {
    for (const t of sides) f.block([s * 5.822, 13.581, t * 5.745], [1.241, 4.692, 1.367], zinc);
    f.block([0, 11.914, s * 5.949], [12.931, 1.445, 1.37], iron);
    f.block([s * 5.867, 11.854, 0], [1.258, 1.229, 11.175], iron);
    f.block([0, 11.733, s * 6.642], [6.244, 0.482, 0.371], amber);
  }
  return f.finish();
}

export function platforms(yard: Yard, site: Terminal) {
  const f = new Frame();
  platform(f, site);
  const group = { kind: 2250, range: 13700 };
  yard.add(f.finish(), [{ model: transform(site.base()) }], group);
  yard.add(
    casing(site),
    bays.map((x) => ({ model: transform(site.base(x)) })),
    group,
  );
  yard.add(
    apron(),
    slots.map((x) => ({ model: transform(site.base(x)) })),
    { kind: 2251, range: 2325, shadow: false },
  );
}
