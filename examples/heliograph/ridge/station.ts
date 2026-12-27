import type { Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  concrete,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  orange,
  steel,
  windowpane,
} from "../solar/frame.ts";
import {
  base,
  bulb,
  type Collider,
  type HeightAt,
  type Mount,
  offset,
  platform,
  red,
  slate,
  yellow,
} from "./site.ts";

function support(f: Frame, heightAt: HeightAt) {
  const [cx, y, cz] = platform;
  for (const x of [18, 55, 92]) {
    for (const s of [-1, 1]) {
      const z = s * 21,
        h = heightAt(cx + x, cz + z) - y - 4;
      const foot: Vec3 = [x, h, z];
      f.drum(foot, 4.7, 10, concrete, 4.4, 16);
      f.beam(foot, [x, -8, z], 2.9, 3.9, red);
      f.beam([x, h + 4, z], [x - 31, -7, z], 2.22, 2.3, ivory);
      f.beam([x, h + 4, z], [x + 20, -7, z], 1.7, 1.89, steel);
      f.beam([x, h + 4, z], [x, -8, -z], 1.19, 1.3, iron);
      f.beam([x, -10, z], [x - 44, -9, z], 1.8, 2.8, red);
      for (let yy = h + 8; yy < -11; yy += 8) f.block([x, yy, z], [3.65, 1.24, 4.33], ivory);
    }
  }
  for (const z of [-21, 21]) {
    f.block([26, -5, z], [128, 4.68, 4.86], slate);
    for (let i = -34; i < 88; i += 8) f.block([i, -5, z], [1.6, 5.53, 5.22], red);
    f.beam([18, -44, z], [-35, -7, z], 2.17, 3.31, red);
    f.beam([18, -37, z], [-36, -7, z], 0.98, 1.3, ceramic);
    for (let i = 0; i < 7; i++) {
      const x = -30 + i * 7.03;
      f.beam([x, -8, z], [x, -9.42 - i * 4.92, z], 0.96, 0.92, steel);
    }
  }
}

function apron(f: Frame) {
  f.hull(
    [
      [-7, 9, 0, 44, 29],
      [-3, 9, 0, 51, 35],
      [-0.61, 9, 0, 51, 35],
    ],
    ivory,
    0.42,
  );
  f.hull(
    [
      [-3.4, 9, 0, 50.66, 34.93],
      [-2.78, 9, 0, 51.42, 35.46],
      [-1.96, 9, 0, 51.26, 35.24],
    ],
    red,
    0.41,
  );
  f.hull(
    [
      [-0.86, 9, 0, 50.8, 34.7],
      [-0.01, 9, 0, 50, 34.2],
    ],
    slate,
    0.42,
  );

  for (const side of [-1, 1]) {
    f.block([4, 0.11, side * 30.88], [60, 0.3, 1.1], yellow);
    f.block([1, 0.13, side * 33.4], [55, 0.35, 1.12], ivory);
    for (let i = -25; i <= 28; i += 5) {
      f.block([i, 0.34, side * 33.39], [3.3, 0.28, 0.76], frost);
      f.block([side * 30.88, 0.08, i], [0.87, 0.24, 3], i % 3 ? ivory : orange);
    }
    for (const x of [-30, 32, 54]) {
      f.block([x, 0.39, side * 31], [3.8, 1.14, 3.2], red, 0.19);
      f.drum([x, 1.52, side * 31], 0.45, 1.15, amber, 0.58, 14);
    }
  }
}

function labs(f: Frame) {
  f.hull(
    [
      [-6.1, 71, 0, 28, 27],
      [-2, 71, 0, 34, 33],
      [1.8, 71, 0, 34, 33],
    ],
    concrete,
  );
  f.hull(
    [
      [1.6, 73, 0, 25, 25],
      [8.44, 72, 0, 26, 26],
      [11.2, 71, 0, 28, 27],
    ],
    slate,
  );
  f.hull(
    [
      [9.7, 69, 0, 27, 28],
      [12.56, 66, 0, 30, 30],
      [14, 66, 0, 30.56, 31],
    ],
    red,
  );
  f.hull(
    [
      [13.7, 66, 0, 28.5, 29],
      [20, 65, 0, 29.8, 30],
    ],
    windowpane,
  );
  f.hull(
    [
      [19.6, 64, 0, 31, 32],
      [21.12, 64, 0, 31, 32],
      [22.23, 66, 0, 27, 29.8],
    ],
    ivory,
  );
  f.block([67, 22.45, 0], [41, 0.71, 41], steel);
  for (const s of [-1, 1]) {
    f.block([63, 13.75, s * 30.56], [43, 0.43, 1.76], frost);
    f.block([69, 6, s * 26.13], [28, 4.21, 0.25], glass);
    for (let i = -20; i <= 20; i += 4) {
      f.beam([66 + i, 13, s * 29.11], [63 + i, 20, s * 30.18], 0.57, 0.53, iron);
      if (i % 8 === 0) f.beam([69 + i, 2, s * 29.86], [66 + i, 12, s * 29.9], 1.64, 1.73, ivory);
    }
  }
  for (let z = -20; z <= 20; z += 4) {
    f.beam([37.05, 13, z], [34.85, 20, z], 0.54, 0.57, iron);
    f.block([41, 10.42, z], [2.5, 0.48, 2.68], amber);
  }
  f.block([35.41, 19.41, 0], [1.38, 0.44, 41], frost);
  for (const z of [-16, 16]) {
    f.block([61, 24, z], [13, 3.65, 9.3], ceramic, 0.66);
    for (let i = -5; i <= 5; i += 1.54)
      f.block([61 + i, 25.95, z], [0.86, 1.1, 7.62], iron, 0, [0, 0, 0.48]);
  }
  f.drum([46, 27, -15], 0.33, 10, red, 0.22, 12);
  f.drum([46, 32.76, -15], 0.52, 1.68, bulb, 0.47, 12);
}

export function station(add: Mount, heightAt: HeightAt) {
  const out = new Frame();
  support(out, heightAt);
  add({ name: "labs", model: out, poses: [base(platform)] });
  const room = new Frame();
  labs(room);
  add({ name: "control", model: room, poses: [base(offset(platform, 5, 0, 0))] });
  const pad = new Frame();
  apron(pad);
  add({ name: "slab", model: pad, poses: [base(platform)] });
  const signal = new Frame();
  signal.block([0, -0.1, 0], [58, 0.2, 58], iron);
  const [deck] = add({
    name: "apron",
    model: signal,
    poses: [base(platform)],
    variant: 1802,
    moving: true,
  });
  return (active: number) => {
    deck.parameter = active;
  };
}

export function deckHulls(out: Collider[]) {
  const block = (at: Vec3, size: Vec3) => out.push({ center: offset(platform, ...at), size });
  block([9, -4, 0], [99, 8, 57]);
  block([7, -3.4, 0], [71, 6.8, 67]);
  block([77, 4, 0], [64, 13, 54]);
  block([71, 16, 0], [59, 11, 57]);
  block([69, 21, 0], [62, 2.2, 63]);
  block([62, 11.5, -49], [7, 5, 44]);
  block([108, 8, 0], [22, 5.8, 10]);
  for (const side of [-1, 1]) block([84, 31, side * 18], [1.6, 18, 1.6]);
  for (const s of [-1, 1]) {
    for (const x of [18, 55, 92]) block([x, -31, s * 21], [3.9, 49, 4.4]);
    for (let j = 0; j < 6; j++) block([-30 + j * 8, -10 - j * 4, s * 21], [8.25, 7 + j * 8, 4.1]);
    block([66, 24, s * 16], [14, 4.2, 9]);
  }
}
