import { surface, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  concrete,
  enamel,
  Frame,
  frost,
  halfSpan,
  iron,
  ivory,
  marine,
  model,
  orange,
  sides,
  signal,
  steel,
  tau,
  windowpane,
  world,
  type Yard,
} from "./alignment.ts";

export const cliff = -174;
export const apronHeight = 502;
export const gorgeSite = world(-halfSpan, apronHeight, cliff);

function plinth(f: Frame) {
  f.hull(
    [
      [224, -17, 0, 46, 41],
      [331, -17, 0, 46, 41],
      [347, -15, 0, 55, 49],
      [358, -15, 0, 55, 49],
    ],
    concrete,
  );
  f.hull(
    [
      [245, 9, 0, 16, 14],
      [351, 9, 0, 24, 22],
      [367, 2, 0, 29, 24],
      [416, 0, 0, 18, 13],
      [441, 0, 0, 18, 13],
    ],
    concrete,
  );
  f.block([-17, 359, 0], [112, 5, 101], iron);
  f.block([-23, 364, 0], [91, 9, 91], marine);
  f.drum([0, 368, 0], 35, 9, steel, 34, 12);
  f.drum([0, 370, 0], 35, 2.3, signal, 35, 12);
  for (const s of sides) {
    for (const t of sides) {
      f.beam([s * 35, 362, t * 28], [s * 16, 405, t * 21], 7.75, 8, ivory);
      f.beam([s * 16, 404, t * 21], [s * 23, 458, t * 21], 7.94, 8, marine);
      f.beam([s * 19, 431, t * 21], [s * 42, 474, t * 25], 5.3, 7.61, iron);
      f.pipe(
        [
          [s * 33, 362, t * 33],
          [s * 23, 389, t * 31],
          [s * 23, 420, t * 28],
          [s * 33, 444, t * 27],
          [s * 33, 466, t * 27],
        ],
        1.91,
        orange,
      );
      f.pipe(
        [
          [s * 42, 359, t * 43],
          [s * 32, 371, t * 41],
          [s * 23, 399, t * 31],
          [s * 23, 420, t * 31],
          [s * 29, 450, t * 29],
        ],
        1.17,
        steel,
      );
    }
    f.block([s * 18, 409, 0], [6, 76, 15], enamel);
    f.block([s * 21, 409, 0], [2.81, 64, 11], coal);
    f.block([s * 22.49, 409, 0], [1.67, 41, 2.69], amber);
    f.block([s * 21, 398, 0], [9, 4.63, 46], steel);
    for (let j = 0; j < 4; j++) f.block([s * 22, 403 + j * 9, 0], [5, 2.78, 16], iron);
    f.block([s * 36, 364, 43], [6.1, 6.4, 8], orange);
  }
}
function cabinet(f: Frame) {
  f.hull(
    [
      [439, 0, 0, 26, 21],
      [451, 0, 0, 35, 24],
      [467, 0, 0, 37, 28],
      [477, 0, 0, 43, 36],
    ],
    iron,
    0.53,
  );
  f.hull(
    [
      [449, 0, 0, 36, 27],
      [463, 0, 0, 36, 27],
    ],
    enamel,
    0.47,
  );
  f.hull(
    [
      [452, 0, 0, 37, 28],
      [459, 0, 0, 37, 28],
    ],
    windowpane,
    0.47,
  );
  f.hull(
    [
      [466, 0, 0, 40, 31],
      [473, 0, 0, 44, 37],
    ],
    ivory,
    0.51,
  );
  f.hull(
    [
      [472, 0, 0, 44, 37],
      [477, 0, 0, 45, 38],
    ],
    orange,
    0.52,
  );
  f.drum([0, 478, 0], 46, 5, enamel, 45, 32);
  f.drum([0, 485, 0], 41, 11, windowpane, 42, 48);
  f.drum([0, 491, 0], 43, 4, iron, 44, 48);
  f.drum([0, 494, 0], 45, 3, ivory, 44, 48);
  f.drum([0, 496, 0], 41, 3.89, orange, 41, 48);
  f.drum([0, 499.22, 0], 41, 3.96, steel, 40, 64);
  f.drum([0, 500.32, 0], 40.11, 2.1, coal, 39, 80);
  f.drum([0, 501.21, 0], 37.6, 1.14, enamel, 37.2, 80);
  for (let j = 0; j < 32; j++) {
    const a = (j * tau) / 32;
    const p = (r: number, y: number): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
    f.beam(p(42, 479), p(43, 492), 1.42, 1.37, j % 4 === 0 ? signal : steel);
    f.block(p(40.7, 499), [6.3, 2.66, 2.21], iron, 0.26, [0, a, 0]);
    f.block(p(41.91, 499), [4.5, 0.64, 0.26], j % 4 ? ivory : frost, 0, [0, a, 0]);
    if (j % 8 === 0) {
      f.block(p(43.61, 485), [11.3, 12, 5.34], enamel, 0.62, [0, a, 0]);
      for (let k = 0; k < 3; k++)
        f.block(p(46.2, 481 + k * 3.16), [7.38, 1.54, 1.74], ceramic, 0.17, [0, a, 0]);
    }
  }
}

function connector(f: Frame) {
  f.block([0, 453, 80], [15.1, 6.2, 92], iron);
  f.block([0, 460, 80], [12.4, 8.7, 92], windowpane);
  f.block([0, 464.3, 80], [14.7, 3.16, 92], enamel);
  f.block([0, 465.74, 80], [15.1, 1.72, 92], ivory);
  for (const k of sides) {
    f.block([k * 7.1, 454, 80], [1.71, 2.21, 91], orange);
    for (let j = 0; j < 10; j++) {
      const z = 35 + j * 8.9;
      f.beam([k * 7, 455, z], [k * 7, 464, z + 5.84], 1.31, 1.49, steel);
    }
    f.beam([k * 6.81, 454, 76], [k * 6.81, 425, 119], 3.11, 4.11, iron);
    f.beam([k * 6.81, 454, 80], [k * 6.81, 429, 31], 3.11, 4.11, steel);
  }
}

export function weather(yard: Yard) {
  const frame = new Frame();
  plinth(frame);
  cabinet(frame);
  connector(frame);
  const pose = model(-halfSpan, 0, cliff);
  yard.add(frame.finish(), [pose]);
  const top = yard.add(
    surface(96, 1, (u, v) => [
      -38 * v * Math.sin(tau * u),
      apronHeight,
      38 * v * Math.cos(tau * u),
    ]),
    [pose],
    1703,
  );
  return (active: number) => {
    const panel = top.instances[0];
    if (panel.parameter === active) return;
    panel.parameter = active;
    top.revision++;
  };
}
