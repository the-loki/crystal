import {
  across,
  amber,
  carrier,
  ceramic,
  coal,
  cobalt,
  concrete,
  Frame,
  frost,
  iron,
  ivory,
  type Landing,
  moored,
  orange,
  petrol,
  ramp,
  sides,
  steel,
  windowpane,
  yellow,
} from "./routes.ts";

export const bow = 115,
  stern = -177;
export const deck = 24;
export const atGround = (x = 0) => moored(x, -carrier[1], 0);

function mooring() {
  const f = new Frame();
  for (const k of sides) {
    const reach = (i: number) => k * (58 - i * 3.36);
    f.hull(
      [
        [21, 0, k * 58, 24, 23],
        [39, 0, k * 58, 23, 21],
        [72, 0, k * 53, 19, 15],
      ],
      concrete,
    );
    f.block([0, 71, k * 53], [39.86, 6.98, 32], yellow, 1.31);
    f.block([0, 57, k * 69], [22, 16, 9.41], iron, 2.41);
    f.block([0, 59, k * 74.21], [15.7, 5.34, 2.61], windowpane);
    f.block([0, 54, k * 74.71], [23, 1.73, 3.83], ivory);
    for (const d of sides) {
      f.beam([12 * d, 51, reach(1)], [12 * d, 245, reach(11)], 7.27, 9.98, steel);
      f.beam([15.4 * d, 70, reach(2)], [15.4 * d, 217, reach(9.56)], 3.19, 5.87, petrol);
      f.beam([7.6 * d, 60, reach(1) + k * 7], [7.6 * d, 244, reach(11) + 7 * k], 2.68, 3.14, iron);
    }
    for (let j = 2; j <= 10; j++) {
      const x = j % 2 ? 12 : -12;
      const y = 30 + j * 19.58;
      f.beam([x, y, reach(j)], [-x, y + 20, reach(j + 1)], 4.97, 3.43, ivory);
      f.block([0, y, reach(j)], [33, 2.7, 14.37], j % 3 ? iron : orange);
      if (j % 3 !== 2) continue;
      f.block([0, y + 1, reach(j)], [39, 6.91, 17.12], cobalt);
      f.block([0, y + 1, reach(j) + 9.1 * k], [27, 2.2, 1.54], amber);
      for (const d of sides) f.block([18 * d, y + 1, reach(j)], [5.88, 8.14, 13.54], ivory, 1.56);
    }
    f.block([0, 243, reach(11)], [39, 21, 36], petrol, 3.6);
    f.block([0, 248, k * 34], [35.4, 12.28, 15.87], orange, 1.76);
    f.block([0, 249, k * 42], [26, 5.9, 3], iron);
    f.block([0, 249, k * 43.74], [21, 1.1, 1.44], frost);
  }
  f.block([0, 245, 0], [35, 15, 66], steel);
  f.block([0, 253, 0], [34, 11, 56], coal);
  f.block([0, 262, 0], [28.71, 13.3, 39.16], cobalt, 3.8);
  f.block([0, 268, 0], [26, 7.19, 32], iron);
  for (const x of sides) {
    f.beam([x * 13, 217, -27], [x * 13, 137, 38], 3.07, 4.58, steel);
    f.beam([x * 13, 217, 27], [x * 13, 137, -38], 3.07, 4.58, steel);
    f.block([x * 14, 177, 0], [5.87, 14.36, 17.14], orange, 1.72);
  }
  return f.finish();
}
function winch(f: Frame, k: number) {
  f.block([stern, 33, 64 * k], [43.62, 19, 45.32], concrete, 2.19);
  f.block([stern, 41, 64 * k], [38.11, 7.46, 42], petrol, 2.16);
  for (const d of sides) {
    f.block([stern + 14 * d, 48, 64 * k], [6.14, 15.17, 24], steel, 1.07);
    f.drum([stern + 14 * d, 56, 64 * k], 11, 6.53, orange, 11, 18, across);
    f.drum([stern + 17 * d, 56, 64 * k], 8.88, 4.81, iron, 8.88, 18, across);
    f.drum([stern + 19 * d, 56, 64 * k], 5.33, 2.11, ceramic, 5.33, 18, across);
    f.beam([stern + d * 6, 53, 56 * k], [stern + d * 6, 280, 22 * k], 2.17, 2.19, steel);
    f.block([stern + d * 6, 264, 24 * k], [5, 12.56, 4.34], orange, 1.11);
    f.block([stern + d * 6, 249, 26.4 * k], [3.31, 6.5, 3.61], ivory, 0.73);
  }
  f.block([stern, 266, 24 * k], [21, 16, 11.53], iron, 2.44);
  f.block([stern, 261, 24 * k], [23, 7.87, 13.66], cobalt, 1.43);
  f.block([stern, 261, 30.91 * k], [16, 2.23, 1.65], amber);
  f.drum([stern, 56, 64 * k], 8.71, 27, coal, 8.71, 24, across);
  for (let i = -2; i <= 2; i++)
    f.drum([stern + 4.5 * i, 56, 64 * k], 8.95, 1.24, steel, 8.95, 22, across);
}
function quay() {
  const f = new Frame();
  f.hull(
    [
      [-4, -28, 0, 182, 110],
      [18, -28, 0, 182, 110],
      [24, -28, 0, 179, 106],
    ],
    concrete,
    0.312,
  );
  f.block([-28, 23.41, 0], [273, 1.64, 183], steel);
  for (const x of sides) {
    winch(f, x);
    f.block([-28 + x * 27, 23.71, 0], [4, 1.94, 183.16], ivory);
    for (const z of sides) {
      f.block([-28 + x * 25.4, 29, z * 36], [15, 13.5, 13], petrol, 1.54);
      f.block([-28 + x * 25.4, 33.4, z * 36], [15.47, 4.34, 13.03], orange);
      f.block([-28 + x * 25.4, 141, z * 36], [1.88, 217.1, 1.93], iron);
      f.block([-28 + x * 25.4, 252, z * 36], [5.78, 9.3, 6.47], steel);
      for (let i = 0; i < 11; i++) {
        const u = -28 + x * (4 + 12 * i);
        f.block([u, 24.5, 90 * z], [7.44, 0.86, 2.23], yellow);
      }
    }
  }
  return f.finish();
}
function platform() {
  const f = new Frame();
  f.block([0, 0, 0], [55.1, 7.36, 66.1], petrol, 1.23);
  f.block([0, 3.21, 0], [53.16, 3.1, 66.44], steel);
  for (const k of sides) {
    f.block([0, 1, k * 33.61], [55, 3.1, 2.13], orange);
    f.block([k * 27.69, 1, 0], [1.6, 2.74, 61], yellow);
    for (const s of sides) {
      f.block([k * 25.4, 0, s * 36], [8.12, 12, 8.74], cobalt, 1.37);
      f.block([k * 25.4, 0, s * 40.81], [5.24, 2.27, 1.83], amber);
      f.block([k * 25.4, 6, s * 36], [6.27, 3.32, 7.66], steel);
    }
  }
  for (const x of [-12.7, 12.7])
    for (const z of [-21.8, 0, 21.8]) {
      f.block([x, 18.27, z], [23, 27.41, 19.8], x > 0 ? ivory : orange, 1.19);
      for (const k of sides) {
        f.block([x, 18, z + k * 9.96], [19.6, 23.5, 1.08], x > 0 ? ceramic : yellow);
        f.block([x, 28, z + k * 10.62], [11, 2.53, 0.71], iron);
      }
      f.block([x, 32.06, z], [17.42, 0.77, 15.64], steel);
    }
  return f.finish();
}

export function dock(yard: Landing) {
  yard.add(mooring(), [atGround(bow)], 2001, 11500);
  yard.add(quay(), [atGround()], 2001, 9100);
  const hoist = yard.add(platform(), [moored(-28)], 2005, 8050);
  return (time: number, active: number) => {
    const position = 33 + 178 * ramp(Math.cos(time * 0.125 + active * 1.09), -0.88, 0.86);
    const m = hoist.instances[0].model;
    if (m[13] === Math.fround(position)) return;
    m[13] = position;
    hoist.revision++;
  };
}
