import { ash, bone, cement, Frame, iron, jade, ore, rust, sea, sides, slate } from "./yard.ts";

// 64 by 36 m is the unscaled facade module. Only the rear core survived on
// the damaged lots. Leave the outer columns clear of intact floor plates.
export function skeleton(floors: number) {
  const f = new Frame();
  f.block([0, 0.57, 0], [65.8, 1.12, 37.7], slate);
  for (let i = 0; i < floors; i++) {
    const y = (i + 1) * 5.24;
    const end = Math.max(-8, 32 - i * (37 / floors));
    const w = end + 32;
    const col = i % 2 ? bone : cement;
    f.block([w * 0.5 - 32, y, -10], [w, 1.18, 16], col);
    f.block([w * 0.235 - 32, y - 0.06, 7], [w * 0.47, 0.89, 18.5], col);
    f.block([w * 0.5 - 32, y - 1.04, -16], [w - 0.35, 1.11, 1.71], ore);
    f.block([w * 0.47 - 33, y - 0.85, 8], [1.18, 0.94, 19.6], ash);
    f.block([end - 1.25, y, -12], [3.5, 1.17, 9.7], slate, 0, [0, 0.43, 0.051]);
    f.block([end + 1, y - 2.39, -6.5], [8.4, 1.36, 5.86], col, 0, [-0.11, 0.3, -0.76]);
    f.block([end + 1.2, y - 1.17, -10.3], [4.1, 0.74, 3.19], ore, 0, [-0.18, -0.62, -0.31]);
    for (let j = 0; j < 3; j++) {
      const len = 1.4 + ((i * 5 + j * 7) % 11) * 0.29;
      f.beam(
        [end - 2, y, -16 + 4 * j],
        [end + len, y - len * 0.3, -16 + 4 * j + 0.73],
        0.23,
        0.23,
        iron,
      );
    }
  }
  for (const x of [-29, -16, -3, 10, 26]) {
    const h = 5.24 * Math.min(floors, Math.ceil(((32 - x) * floors) / 37));
    for (const side of sides) {
      const z = side * 16;
      const col = side < 0 ? h : Math.max(2, h * 0.65);
      f.block([x, col * 0.5, z], [1.35, col, 1.55], cement);
      const l = 1.37 + Math.sin(x * 0.36 + side);
      f.block([x + 0.2, col, z - 0.12], [0.93, 1.24, 0.73], bone, 0, [-0.24, 0.33, 0.42]);
      f.beam([x, col, z], [x + 0.44, col + l, z - 0.19], 0.21, 0.21, iron);
      f.beam([x - 0.12, col, z - 0.42], [x - 0.12, col + l * 0.76, z - 0.23], 0.19, 0.19, iron);
      f.beam([x - 0.31, col, z], [x - l * 0.45, col + l * 0.74, z + 0.67], 0.21, 0.25, ore);
    }
  }
  for (let i = 0; i < 23; i++) {
    const x = ((i * 13) % 29) - 1,
      z = 6 + ((i * 11) % 17) - 10;
    f.block([x, 1.45, z], [4.5 + (i % 5), 2.1, (i % 6) + 1], i % 2 ? ash : cement, 0, [
      0.29 * i,
      0.73 * i,
      -0.33 * i,
    ]);
  }
  f.pipe(
    [
      [-28, 10.16, 16],
      [-25, 4.6, 17],
      [-21, 3.6, 18],
      [-16, 9.32, 16],
    ],
    0.17,
    iron,
    5,
  );
  f.beam([10, 0.97, 14], [-18, floors * 2.9, 15], 1.86, 1.18, rust);
  f.beam([21, 0.56, 11], [2, 6.3, -14], 3.7, 1.42, cement);
  f.beam([28, 1.4, -7], [12, 3, 14], 6, 2, slate);
  f.block([19, 3.61, -1], [12, 3.4, 7.9], ore, 0, [0.12, -0.54, -0.28]);
  f.block([-30.65, 2.61 * floors, -3], [3.1, 5.24 * floors, 7.82], sea);
  return f.finish();
}

export function serviceFloor() {
  const f = new Frame();
  f.block([0, 0.65, 19.5], [60.21, 1.2, 4.77], cement);
  f.block([0, 1.25, 21.8], [60.5, 1.62, 0.7], jade);
  f.block([-11, 1.61, 21.85], [13.1, 0.93, 0.93], ore);
  f.block([33.57, 0.68, -4], [4.9, 1.33, 20.2], cement);
  f.block([35.68, 1.75, -4], [0.84, 1.46, 20.6], rust);
  for (const x of [-25, 0, 24]) f.block([x, 2.77, 19.24], [2.36, 3.7, 3.84], ash);
  return f.finish();
}

export function cistern() {
  const f = new Frame();
  for (const x of [-21, -6]) {
    f.block([x, 1.72, -5], [12, 2.18, 12], slate);
    f.drum([x, 6.8, -5], 4.91, 9, bone, 4.71, 11);
    f.drum([x, 11.3, -5], 5.27, 1.67, jade, 4.74, 11);
    f.drum([x, 12.52, -5], 4.68, 1.52, ash, 2.21, 11);
    f.drum([x, 4.64, -5], 5.26, 0.94, ore, 5.21, 11);
  }
  f.pipe(
    [
      [-21, 12, -5],
      [-21, 15, -5],
      [-6, 15, -5],
      [-6, 12, -5],
    ],
    0.62,
    iron,
    5,
  );
  return f.finish();
}
