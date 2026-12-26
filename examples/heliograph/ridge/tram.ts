import type { Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  ceramic,
  coal,
  concrete,
  Frame,
  frost,
  iron,
  ivory,
  steel,
  tau,
  windowpane,
} from "../solar/frame.ts";
import {
  base,
  bulb,
  type Collider,
  type HeightAt,
  type Mount,
  offset,
  path,
  red,
  slate,
  yellow,
} from "./site.ts";

export const line: Vec3[] = [
  [12864, 1938, -1632],
  [12592, 1782, -1828],
  [12288, 1692, -2048],
  [11944, 1480, -2296],
];
const angle = Math.atan2(-920, -664);
const sin = Math.sin(angle),
  cos = Math.cos(angle);
const lane = 6;
const spans = [0, 0.289, 0.624, 1];
const sag = [16, 22, 15];

function local(point: Vec3, x: number, y: number, z: number): Vec3 {
  return offset(point, x * cos + z * sin, y, -x * sin + z * cos);
}

function track(t: number, side: number): Vec3 {
  const span = t < spans[1] ? 0 : t < spans[2] ? 1 : 2;
  const u = (t - spans[span]) / (spans[span + 1] - spans[span]);
  const [x, y, z] = line[span],
    [nx, ny, nz] = line[span + 1];
  return offset(
    line[span],
    (nx - x) * u + side * cos,
    (ny - y) * u - 4 * sag[span] * u * (1 - u),
    (nz - z) * u - side * sin,
  );
}

function wires() {
  const out = new Frame();
  const [x, y, z] = line[0];
  for (const side of [-lane, lane]) {
    for (let span = 0; span < 3; span++) {
      const cable = (d: number, h: number) =>
        path(23, (t) =>
          offset(track(spans[span] + t * (spans[span + 1] - spans[span]), side + d), -x, h - y, -z),
        );
      for (const d of [-0.54, 0.54]) out.pipe(cable(d, 0), 0.145, coal);
      out.pipe(cable(0, 1.16), 0.084, iron);
      for (let j = 1; j < 9; j++) {
        const at = offset(
          track(spans[span] + (j / 9) * (spans[span + 1] - spans[span]), side),
          -x,
          1.16 - y,
          -z,
        );
        out.drum(at, 0.48, 0.73, j % 2 ? red : ivory, 0.48, 10);
      }
    }
  }
  return out;
}

function car() {
  const f = new Frame();
  f.hull(
    [
      [-10.1, 0, 0, 1.52, 3.14],
      [-9.54, 0, 0, 2.04, 3.89],
      [-8.68, 0, 0, 2.1, 4.02],
    ],
    red,
  );
  f.hull(
    [
      [-8.69, 0, 0, 1.96, 3.92],
      [-6.18, 0, 0, 1.9, 3.49],
    ],
    windowpane,
  );
  f.hull(
    [
      [-6.21, 0, 0, 1.97, 3.58],
      [-5.66, 0, 0, 1.94, 3.36],
      [-5.14, 0, 0, 1.49, 2.63],
    ],
    ivory,
  );
  f.block([0, -5.26, 0], [2.4, 0.76, 4.71], slate, 0.19);
  f.block([0, -0.42, 0], [1.29, 0.89, 2.77], iron, 0.13);
  for (const s of [-1, 1]) {
    for (const z of [-2.97, -1, 1, 2.97])
      f.beam([1.93 * s, -8.89, z], [1.87 * s, -6.01, z * 0.91], 0.12, 0.14, steel);
    f.block([s * 2.1, -9.16, 0], [0.082, 0.17, 6.49], ivory);
    f.block([0, -9.13, s * 4], [2.54, 0.24, 0.12], frost);
    f.beam([s * 0.66, -5.01, -2], [s * 0.41, -0.34, 0.54], 0.32, 0.38, red);
    f.beam([s * 0.66, -5.01, 2], [s * 0.41, -0.34, -0.54], 0.32, 0.38, steel);
    f.drum([0, -4.66, s * 2.29], 0.24, 0.48, amber, 0.24, 10);
    for (const z of [-1.24, 0, 1.24])
      f.drum([s * 0.59, -0.13, z], 0.44, 0.41, ceramic, 0.44, 14, across);
  }
  return f;
}

function landing(top: Vec3, heightAt: HeightAt, x: number, z: number) {
  const [a, y, b] = local(top, x, 0, z);
  return heightAt(a, b) - y - 3;
}

function pier(top: Vec3, heightAt: HeightAt) {
  const f = new Frame();
  f.hull(
    [
      [0.91, 0, 0, 1.63, 1.6],
      [3.61, 0, 0, 9.91, 1.9],
      [5.48, 0, 0, 10.03, 2.1],
    ],
    red,
  );
  f.block([0, 5.62, 0], [20.92, 0.58, 4.73], ceramic);
  for (const s of [-1, 1]) {
    f.block([s * 6, 1.98, 0], [2.31, 1.27, 4.63], iron);
    f.drum([s * 9, 6.3, 0], 0.51, 1.04, bulb, 0.46, 14);
    for (const end of [-1, 1]) {
      const x = 7.7 * s,
        z = 6.44 * end,
        h = landing(top, heightAt, x, z);
      f.drum([x, h, z], 2.62, 8.4, concrete, 2.28, 12);
      f.beam([x, h, z], [1.29 * s, 1.13, 1.33 * end], 1.43, 1.41, ivory);
      const leg = (sign: number, t: number): Vec3 => [
        sign * s * (7.7 - 6.41 * t),
        h + (1.13 - h) * t,
        end * (6.44 - 5.11 * t),
      ];
      for (let i = 0; i < 7; i++) {
        f.beam(leg(1, i / 7), leg(-1, (i + 1) / 7), 0.69, 0.84, red);
        f.beam(leg(1, i / 7), leg(-1, i / 7), 0.64, 0.83, slate);
        f.beam(
          leg(1, i / 7),
          offset(leg(1, (i + 1) / 7), 0, 0, -end * 2 * (6.44 - (5.11 * (i + 1)) / 7)),
          0.58,
          0.61,
          steel,
        );
      }
    }
  }
  return f;
}

function terminal(point: Vec3, side: number, heightAt: HeightAt) {
  const f = new Frame();
  f.hull(
    [
      [-15.1, 0, -3 * side, 11, 18],
      [-11, 0, -3 * side, 14.4, 22],
      [-10.31, 0, -3 * side, 14.4, 22],
    ],
    slate,
  );
  f.hull(
    [
      [0.9, 0, 0, 14.38, 21.65],
      [2, 0, 0, 14.48, 22],
      [4.87, 0, -4 * side, 12, 16],
    ],
    ivory,
  );
  f.block([0, -3.18, -13 * side], [22.16, 14.69, 9], red, 0.52);
  f.block([0, -2.9, -17.37 * side], [19.51, 7.2, 0.66], windowpane);
  f.block([0, 4.35, -8 * side], [18, 2.64, 14], steel, 0.61);
  for (const x of [-11, 11]) {
    for (const z of [-17, 0, 12]) {
      const h = landing(point, heightAt, x, z * side);
      f.drum([x, h, z * side], 3.4, 8, concrete, 2.96, 14);
      f.beam([x, h, z * side], [x, -10, z * side], 2.82, 3.1, concrete);
      f.beam([x, h + 2, z * side], [-x, -12, z * side], 1.1, 1.68, red);
      f.beam([x, -12, z * side], [x, 1.2, z * side + side * 4], 1.8, 1.7, ivory);
    }
    f.block([x, -0.17, 0.25], [2.63, 2.29, 40], red);
    f.block([x, -1.54, 3.61 * side], [2.69, 0.54, 32], frost);
    f.drum([x, 4.28, 15 * side], 0.51, 2.98, amber, 0.47, 12);
  }
  for (const s of [-1, 1]) f.block([s * 2.68, -10.23, 3 * side], [0.8, 0.18, 25], yellow);
  return f;
}

export function tram(add: Mount, heightAt: HeightAt) {
  add({ name: "wires", model: wires(), poses: [base(line[0])], shadow: false, near: 5300 });
  line.forEach((anchor, i) => {
    const model =
      i === 0 || i === 3 ? terminal(anchor, i === 0 ? 1 : -1, heightAt) : pier(anchor, heightAt);
    add({ name: `tram-${i}`, model, poses: [base(anchor, angle)] });
  });
  const cabins = add({
    name: "cabins",
    variant: 1804,
    model: car(),
    poses: [base(line[0], angle), base(line[3], angle)],
    moving: true,
    near: 7300,
  });
  return (time: number) => {
    const t = 0.5 - 0.5 * Math.cos((time * tau) / 232);
    cabins[0].model.set(track(t, lane), 12);
    cabins[1].model.set(track(1 - t, -lane), 12);
  };
}

export function tramHulls(out: Collider[]) {
  line.forEach((top, i) => {
    const block = (x: number, y: number, z: number, size: Vec3) =>
      out.push({ center: local(top, x, y, z), size, yaw: angle });
    if (i === 1 || i === 2) {
      block(0, -35, 0, [6, 72, 6]);
      block(0, -76, 0, [14, 17, 13]);
      block(0, 4, 0, [20, 4, 5]);
      return;
    }
    const s = i === 0 ? 1 : -1;
    block(0, -13, -3 * s, [27, 5, 41]);
    block(0, -2, -13 * s, [22, 16, 9]);
    block(0, 3, 0, [27, 4, 40]);
    for (const x of [-11, 11]) block(x, i === 0 ? -29 : -16, 0, [3, i === 0 ? 59 : 33, 33]);
  });
}
