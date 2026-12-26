import { box, type Color, cylinder, roundedBox, surface, type Vec3 } from "@crystal/geometry";
import { curve, Forge, plus, tau } from "../hero/forge.ts";

export { diamond, plate } from "../foes/alloy.ts";
export { curve, plus, tau };
export const zero: Vec3 = [0, 0, 0];
export const alloy: Color = [0.216, 0.126, 0.045, 1],
  copper: Color = [0.367, 0.177, 0.051, 1],
  oldGold: Color = [0.667, 0.317, 0.071, 0.8];
export const dark: Color = [0.018, 0.041, 0.043, 0.9],
  patina: Color = [0.035, 0.143, 0.128, 0.9];
export const amber: Color = [1, 0.346, 0.042, 0.7],
  flame: Color = [1, 0.617, 0.123, 0.6],
  runic: Color = [0.17, 1, 0.867, 0.5];
export const basanite: Color = [0.067, 0.099, 0.104, 0.4],
  ash: Color = [0.146, 0.191, 0.187, 0.4],
  vermilion: Color = [0.339, 0.034, 0.009, 0.3];
export const rock: Color = [0.763, 0.861, 0.865, 1],
  silt: Color = [0.47, 0.649, 0.625, 1],
  chalk: Color = [1.041, 1.069, 1.047, 1];
export function random(seed: number) {
  let n = seed;
  return (min = 0, max = 1) => {
    n = (Math.imul(1664525, n) + 1013904223) >>> 0;
    return min + (max - min) * (n / 4294967296);
  };
}
export function radial(r: number, y: number, a: number, z = 0): Vec3 {
  return [Math.sin(a) * r, y, z + Math.cos(a) * r];
}

export class Mason extends Forge {
  block(p: Vec3, size: Vec3, color: Color, r = 0, angles: Vec3 = zero) {
    const data = r ? roundedBox(size, r, 1, color) : box(size, color);
    this.add(data, p, angles);
  }
  drum(p: Vec3, r: number, h: number, color: Color, top = r, n = 24, angles: Vec3 = zero) {
    this.add(cylinder(r, top, h, n, color), p, angles);
  }
  band(p: Vec3, r: number, w: number, color: Color, n = 104, start = 0, arc = tau) {
    this.add(
      surface(
        n,
        1,
        (u, v) => radial(r + v * w, 0, start + arc * u),
        color,
        () => [0, 1, 0],
      ),
      p,
    );
  }
}
