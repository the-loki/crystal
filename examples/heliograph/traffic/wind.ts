import { transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  axial,
  ceramic,
  coal,
  cobalt,
  Frame,
  frost,
  gate,
  iron,
  ivory,
  type Landing,
  orange,
  petrol,
  sides,
  steel,
  tau,
  vermilion,
  yellow,
} from "./routes.ts";

function alternator(f: Frame, d: number) {
  const x = 155 * d;
  f.drum([x, 99, 0], 15, 52, petrol, 15, 18, axial);
  f.drum([x, 99, -24], 16, 8, ceramic, 16, 18, axial);
  f.drum([x, 99, -29], 12.14, 5.3, iron, 13.05, 18, axial);
  f.drum([x, 99, -32], 9.47, 4.11, coal, 9.47, 18, axial);
  f.drum([x, 99, 23], 16.23, 10, orange, 16.23, 18, axial);
  f.drum([x, 99, 29], 13.16, 8.72, steel, 13.16, 18, axial);
  f.drum([x, 99, 37], 7.08, 13.4, iron, 7.08, 18, axial);
  for (const k of sides) {
    f.beam([113 * d, 54, 17 * k], [x, 95, 17 * k], 9.6, 9.41, steel);
    f.beam([109 * d, 138, 15 * k], [x, 99, 15 * k], 7.11, 11.37, ivory);
    f.beam([117 * d, 157, 8 * k], [x, 103, 8 * k], 4.9, 4.58, iron);
    f.block([x, 84, 13 * k], [22, 7.4, 13], steel, 1.91);
    f.block([x, 86, 21 * k], [17, 5.14, 4], orange);
    f.block([x, 86, 23 * k], [14, 2.28, 1.69], amber);
  }
  for (let i = -3; i <= 3; i++) {
    f.block([x + i * 2.39, 99, -34], [1.4, 17, 0.96], steel);
    f.block([x + 14 * d, 99, -6 + i * 4.13], [1.47, 12.38, 2.77], iron);
  }
}

function bladeSet() {
  const f = new Frame();
  f.drum([0, 0, 0], 8.3, 9.12, petrol, 8.3, 18, axial);
  f.drum([0, 0, 4.41], 7.43, 4.12, orange, 6.56, 18, axial);
  f.drum([0, 0, 8.41], 6.31, 5.68, ivory, 1.93, 18, axial);
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3,
      c = Math.cos(a),
      s = Math.sin(a);
    const p = (x: number, y: number, z = 0): Vec3 => [c * x - s * y, s * x + c * y, z];
    f.beam(p(6, 0), p(14, 0), 4.06, 6.67, iron);
    f.beam(p(12, 0), p(24, 1.77, 0.61), 6.89, 3.74, steel);
    f.beam(p(12, 1.23, 0.47), p(24, 3.4, 1.06), 5.17, 4.37, cobalt);
    f.beam(p(23, 2.34), p(39, 1.09, 0.63), 5.1, 3.44, ivory);
    f.beam(p(38, 1.23, 0.53), p(44, -0.97, 0.89), 3.83, 2.9, vermilion);
    f.beam(p(42.31, -0.23, 1), p(44.46, -1.17, 1.14), 3.04, 3.15, frost);
  }
  return f.finish();
}
function walkways(f: Frame, d: number) {
  for (const k of sides) {
    const ledge = (x: number, y: number, z: number): Vec3 => [x * d, y, z * k];
    f.block(ledge(89, 138.81, 33), [55.2, 2.78, 16], steel);
    f.block(ledge(89, 142, 41), [54, 0.88, 0.97], yellow);
    f.block(ledge(89, 137, 41), [54, 1.61, 1.84], petrol);
    for (let i = 0; i < 9; i++) {
      const x = 65 + i * 6;
      f.block(ledge(x, 140, 41), [0.83, 5.1, 0.89], iron);
      f.block(ledge(x, 147, 37), [1.47, 8.72, 1.76], steel);
    }
    for (let i = 0; i < 6; i++) {
      f.block(ledge(80 + i * 6.11, 24, 69), [1.36, 7.17, 1.37], petrol);
      f.block(ledge(82 + i * 5.51, 14, 66), [4.37, 12.24, 4.76], iron);
    }
    f.block(ledge(96, 17, 68), [27, 1.54, 2.81], amber);
    f.block(ledge(97, 32, 52), [36, 10.12, 9.09], vermilion, 1.37);
    f.block(ledge(97, 31, 56.11), [34, 5.14, 4.93], steel, 1.28);
    f.block(ledge(97, 31, 58.61), [24, 2.11, 1.78], iron);
    for (const s of sides) f.block(ledge(77 + s * 10.83, 108, 36.64), [1.36, 24.27, 1.76], steel);
  }
}
export function generators(yard: Landing, f: Frame, base: Vec3) {
  for (const d of sides) {
    alternator(f, d);
    walkways(f, d);
  }
  const fans = yard.add(
    bladeSet(),
    sides.map((d) => transform([gate[0] + 155 * d, base[1] + 99, gate[2] + 46])),
    2008,
    7730,
  );
  let phase = NaN;
  return (t: number, active: number) => {
    const angle = t * 0.965 + active * 1.31;
    if (phase === angle) return;
    phase = angle;
    for (const [i, { model }] of fans.instances.entries()) {
      const a = angle * sides[i] + 0.735 * i;
      model[0] = model[5] = Math.cos(a);
      model[1] = Math.sin(a);
      model[4] = -model[1];
    }
    fans.revision++;
  };
}
