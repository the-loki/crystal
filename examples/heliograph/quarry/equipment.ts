import { multiply, transform, type Vec3 } from "@crystal/geometry";
import { ash, black, chalk, Draft, iron, ochre, sides, tau, zinc } from "./draft.ts";

export function rotor(base: Float32Array, center: Vec3) {
  const axle = multiply(base, transform(center)),
    model = axle.slice();
  function spin(angle: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    for (let i = 0; i < 3; i++) {
      model[i] = axle[i] * c + axle[4 + i] * s;
      model[4 + i] = axle[4 + i] * c - axle[i] * s;
    }
  }
  return { model, spin };
}

export function sheave() {
  const d = new Draft();
  d.disc([0, 0, 0], 7.12, 5.46, black, 36);
  d.disc([0, 0, 0], 7.83, 0.73, ash, 36);
  for (const s of sides) {
    d.disc([0, 0, 2.81 * s], 8.23, 0.76, iron, 36);
    d.disc([0, 0, 3.19 * s], 6.87, 0.78, ochre, 36);
    d.disc([0, 0, 3.64 * s], 5.44, 0.48, ash, 36);
    d.disc([0, 0, 4.18 * s], 2.27, 1.02, iron, 20);
    d.disc([0, 0, 4.97 * s], 1.42, 0.79, zinc, 12);
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8;
      d.block(
        [3.81 * Math.cos(a), 3.81 * Math.sin(a), s * 3.99],
        [3.24, 0.88, 0.57],
        i === 0 ? chalk : iron,
        [0, 0, a],
      );
    }
  }
  return d.mesh();
}

export function walkway(d: Draft, a: Vec3, b: Vec3, width: number) {
  const length = Math.hypot(a[0] - b[0], a[2] - b[2]);
  const n = Math.ceil(length / 5.82);
  d.beam(a, b, width, iron, 0.47);
  const dx = (0.46 * width * (b[2] - a[2])) / length,
    dz = (0.46 * width * (a[0] - b[0])) / length;
  for (const s of sides) {
    const x = a[0] + s * dx,
      z = a[2] + s * dz;
    for (const h of [0.88, 1.74])
      d.beam([x, a[1] + h, z], [b[0] + s * dx, b[1] + h, b[2] + s * dz], 0.183, ochre);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      d.block(
        [x + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.916, z + (b[2] - a[2]) * t],
        [0.203, 1.77, 0.203],
        ochre,
      );
    }
  }
}

export function ladder(d: Draft, x: number, z: number, y: number, top: number) {
  for (const s of sides) d.block([x + s * 0.71, (y + top) / 2, z], [0.19, top - y, 0.23], ochre);
  for (let h = y + 0.32; h <= top; h += 0.68) d.block([x, h, z], [1.56, 0.136, 0.143], zinc);
}
