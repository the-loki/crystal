import { transform } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import { sign } from "../quarry/sign.ts";
import {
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
import { bays, type Terminal } from "./terminal.ts";
import type { Yard } from "./yard.ts";

export function exchangeBoxes({ base, bed }: Terminal): Collider[] {
  const out: Collider[] = [{ center: base(0, -45.112, 68), size: [589.014, 17.226, 20.778] }];
  for (const x of bays) {
    const h = bed(x, 0, 19, 21);
    out.push({ center: base(x, -34.661, 0), size: [111.421, 56.023, 66.267] });
    out.push({ center: base(x, (h - 60) * 0.5, 0), size: [39.72, -60 - h, 42.738] });
    out.push({ center: base(x, -44.871, 49.221), size: [34.17, 21.421, 49.872] });
  }
  return out;
}

function hall() {
  const f = new Frame();
  f.hull(
    [
      [-62, 0, 0, 19.256, 19.896],
      [-52.77, 0, 0, 36.833, 27.078],
      [-41.442, 0, 0, 42.391, 29.884],
      [-27.714, 0, 0, 44.867, 30.642],
      [-16.145, 0, 0, 54.123, 32.419],
      [-8.177, 0, 0, 54.126, 32.422],
    ],
    midnight,
  );
  f.hull(
    [
      [-50.273, 0, 0, 38.633, 28.216],
      [-41.249, 0, 0, 43.351, 30.655],
    ],
    sea,
  );
  f.hull(
    [
      [-36.147, 0, 0, 43.831, 30.651],
      [-28.134, 0, 0, 45.316, 31.252],
    ],
    glass,
  );
  f.hull(
    [
      [-28.557, 0, 0, 46.128, 32.135],
      [-24.224, 0, 0, 49.114, 32.341],
    ],
    chalk,
  );
  for (const s of sides) {
    for (let i = -3; i <= 3; i++) {
      f.block([i * 10.282, -34.413, s * 31.159], [0.912, 12.167, 1.942], zinc);
      f.block([i * 10.282, -16.621, s * 31.223], [1.941, 14.576, 3.416], iron);
    }
    f.block([0, -19.966, s * 31.137], [74.362, 3.354, 3.263], ink);
    f.block([0, -19.721, s * 32.971], [70.94, 0.914, 0.788], ice);
    f.block([0, -44.89, s * 29.187], [51.676, 6.881, 2.778], iron);
    f.block([0, -44.471, s * 30.517], [42.24, 2.412, 1.016], saffron);
    for (const t of sides) {
      f.beam(
        [s * 26.637, -52.607, t * 19.849],
        [s * 47.881, -12.712, t * 20.133],
        6.4,
        5.938,
        chalk,
      );
      f.beam(
        [s * 23.607, -52.251, t * 24.284],
        [s * 41.071, -17.445, t * 30.083],
        1.821,
        2.122,
        zinc,
      );
    }
  }
  f.block([0, -44.646, 48.912], [31.622, 16.782, 45.713], iron);
  f.block([0, -37.962, 49.857], [33.95, 3.57, 44.263], sea);
  return f.finish();
}

function pit(f: Frame, x: number, h: number) {
  f.hull(
    [
      [h, x, 0, 19.343, 20.806],
      [h + 13.042, x, 0, 19.346, 20.761],
      [h + 17.611, x, 0, 17.87, 17.533],
    ],
    basalt,
  );
  const height = -53 - h;
  for (const s of sides)
    for (const t of sides) {
      f.block([x + s * 15.93, h + height * 0.5, t * 15.627], [2.836, height - 0.2, 5.467], steel);
      f.block([x + s * 16.726, h + height * 0.5, t * 16.226], [2.827, height - 0.42, 5.632], sea);
      f.block([x + s * 17.948, h + height * 0.5, t * 16.222], [1.162, height - 0.79, 3.586], zinc);
      f.drum([x + s * 10.304, h + height * 0.5, t * 12.19], 0.536, height - 0.56, iron, 0.536, 8);
    }
  for (const s of sides)
    for (let i = 0; i < 6; i++) {
      const y = h + 18.279 + (i * (height - 22.03)) / 6;
      f.beam(
        [x + s * 17.015, y - 2.624, -15.046],
        [x + s * 17.022, y + 10.89, 14.91],
        1.711,
        1.862,
        iron,
      );
      f.beam(
        [x + s * 16.994, y + 10.89, -14.971],
        [x + s * 16.932, y - 2.624, 15.124],
        1.452,
        1.775,
        chalk,
      );
    }
}

function bridge(site: Terminal) {
  const f = new Frame();
  f.block([0, -45.612, 68], [585.721, 13.566, 18.774], sea);
  f.block([0, -39.648, 68], [588.37, 4.897, 20.017], chalk);
  f.block([0, -51.447, 68], [585.728, 3.548, 20.363], midnight);
  for (const s of sides) {
    f.block([0, -45.614, 68 + s * 9.413], [581.876, 4.696, 0.632], glass);
    for (let i = -22; i <= 22; i++) {
      f.block([i * 13.052, -45.629, 68 + s * 9.516], [1.121, 9.363, 1.723], iron);
    }
  }
  for (const x of bays) pit(f, x, site.bed(x, 0, 19, 21));
  return f.finish();
}

function lift() {
  const f = new Frame();
  f.hull(
    [
      [-11.05, 0, 0, 12.763, 13.614],
      [-8.16, 0, 0, 14.019, 14.436],
      [8.844, 0, 0, 14.097, 14.414],
      [11.688, 0, 0, 13.148, 13.991],
    ],
    steel,
  );
  for (const s of sides) {
    f.block([0, 1.271, s * 13.911], [23.78, 11.177, 2.109], sea);
    f.add(sign("NX", 6.16, chalk), [0, 1.123, s * 15.064], [0, s === 1 ? 0 : Math.PI, 0]);
    f.block([0, 8.474, s * 14.764], [19.106, 1.218, 1.569], zinc);
    f.block([0, -7.422, s * 14.242], [22.381, 1.635, 1.267], ice);
  }
  return f.finish();
}

export function exchange(yard: Yard, site: Terminal) {
  const { base, bed } = site;
  const baysBelow = bays.map((x) => ({ model: transform(base(x)) }));
  const lifts = bays.map((x) => ({ model: transform(base(x)), low: bed(x, 0, 19, 21) + 29.337 }));
  yard.add(hall(), baysBelow, { kind: 2272, range: 12710 });
  yard.add(bridge(site), [{ model: transform(base()) }], { kind: 2272, range: 12710 });
  yard.add(lift(), lifts, { kind: 2273, range: 3510, moving: true, shadow: false });
  const elevation = base()[1];
  return (fill: number) => {
    for (const v of lifts) v.model[13] = elevation + v.low + fill * (-76.44 - v.low);
  };
}
