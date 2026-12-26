import { lathe, type Vec3 } from "@crystal/geometry";
import {
  ash,
  black,
  chalk,
  Draft,
  half,
  iron,
  ochre,
  red,
  rust,
  sides,
  tau,
  zinc,
} from "./draft.ts";

function bucket(a: number): Vec3 {
  return [Math.cos(a), Math.sin(a), 0];
}
export function cutter() {
  const d = new Draft();
  d.disc([0, 0, 0], 12.5, 16, ash, 32);
  for (const s of sides) {
    d.disc([0, 0, s * 8.3], 11.9, 1.27, ochre, 36);
    d.disc([0, 0, s * 9.4], 8.3, 1.45, iron, 36);
    d.disc([0, 0, s * 10.6], 6.36, 1.8, ash, 32);
    d.disc([0, 0, s * 11.6], 4.63, 1.21, red, 32);
    d.add(
      lathe(
        [
          [41, -1.9],
          [49, -1.9],
          [49, 1.9],
          [41, 1.9],
          [41, -1.9],
        ],
        72,
      ),
      red,
      [0, 0, s * 6.7],
      [half, 0, 0],
    );
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    const [c, s] = bucket(a);
    const local = (r: number, t: number, z: number): Vec3 => [c * r - s * t, s * r + c * t, z];
    if (i % 2 === 0)
      for (const e of sides) {
        d.beam(local(9, -2.36, e * 4.8), local(43, -5.81, e * 6.23), 2.58, ochre, 2.25);
        d.beam(local(9, 2.36, e * 4.8), local(43, 5.81, e * 6.23), 2.4, ash, 1.96);
      }
    d.block(local(47.7, 0, 0), [5.4, 9.9, 13.6], ash, [0, 0, a]);
    d.block(local(54.1, -4.8, 0), [10.15, 1.72, 16.41], iron, [0, 0, a + 0.43]);
    d.block(local(51.65, 0.37, 0), [2.93, 11.74, 16.43], rust, [0, 0, a - 0.046]);
    d.block(local(59.74, -1.47, 0), [1.67, 11.42, 16.59], ash, [0, 0, a - 0.38]);
    for (const e of sides) {
      d.block(local(54.4, -0.03, e * 8.3), [8.96, 10.35, 1.06], i % 4 ? iron : chalk, [
        0,
        0,
        a - 0.3,
      ]);
      d.block(local(58.7, 0.61, e * 8.33), [2.9, 9.97, 1.19], ash, [0, 0, a - 0.39]);
    }
  }
  return d.mesh();
}

export function cutterHardware() {
  const d = new Draft();
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    const [c, s] = bucket(a);
    const local = (r: number, t: number, z: number): Vec3 => [c * r - s * t, s * r + c * t, z];
    for (const e of sides) {
      d.disc(local(45.18, -0.7, e * 9.16), 2.36, 1.96, ash, 12);
      d.disc(local(45.18, -0.7, e * 10.24), 1.31, 0.78, zinc, 12);
      d.disc(local(10, 0, e * 9.03), 0.513, 0.86, iron, 8);
      d.block(local(54.6, -0.2, e * 8.95), [1.1, 10.1, 0.51], black, [0, 0, a - 0.31]);
      d.block(local(58.7, 0.48, e * 9.02), [0.74, 9.41, 0.43], zinc, [0, 0, a - 0.39]);
      for (const r of [52.67, 55.33]) d.disc(local(r, 1.42, e * 8.93), 0.62, 0.58, ash, 8);
      if (i % 2 === 0) {
        d.beam(local(38.9, -5.48, e * 6.64), local(37.4, 5.61, e * 6.41), 1.16, iron);
        d.beam(local(26.14, -4.11, e * 5.8), local(24.23, 4.14, e * 5.58), 1.06, red);
      }
    }
    for (let n = -2; n <= 2; n++)
      d.block(local(61.98, 4.61, n * 3.49), [1.78, 5.13, 1.82], zinc, [0, 0, a - 0.35]);
  }
  return d.mesh();
}
