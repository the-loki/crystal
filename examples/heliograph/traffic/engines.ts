import { multiply, transform, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  axial,
  ceramic,
  coal,
  cobalt,
  Frame,
  frost,
  iron,
  ivory,
  type Landing,
  moored,
  orange,
  petrol,
  sides,
  steel,
  tau,
  vermilion,
  zero,
} from "./routes.ts";

export const pods = sides.flatMap(
  (side) =>
    [
      [-147, -39, 107 * side],
      [-20, -57, 125 * side],
      [129, -43, 117 * side],
    ] as const,
);

function cowl() {
  const f = new Frame();
  f.hoop(22.1, 4, 0, 24, petrol, 48);
  f.hoop(22.24, 4.51, 10, 6, vermilion, 48);
  f.hoop(22.13, 4.21, 14, 4.2, ivory, 48);
  f.hoop(22.17, 1.68, 16.28, 1.04, iron, 48);
  f.hoop(22.14, 3.92, -13, 4.9, steel, 48);
  f.hoop(22.16, 2.93, -16, 2.68, coal, 48);
  f.hoop(22.65, 0.71, -17.15, 1.31, amber, 48);
  f.drum([0, 0, -2], 6, 19, iron, 6.41, 24, axial);
  f.drum([0, 0, -12], 6.41, 6.31, steel, 5.14, 24, axial);
  f.drum([0, 0, -15], 5.87, 5, coal, 5.18, 24, axial);
  f.drum([0, 0, -17.68], 4, 1.89, cobalt, 4.49, 24, axial);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const p = (r: number, z: number): Vec3 => [r * Math.cos(a), r * Math.sin(a), z];
    f.beam(p(6, -9), p(22.5, -9), 1.47, 1.52, steel);
    f.block(p(26, 0), [2.42, 6.84, 19.68], i % 3 ? ceramic : orange, 0.59, [0, 0, a]);
    f.block(p(27, 1), [1.67, 3.69, 13.81], iron, 0.56, [0, 0, a]);
    f.block(p(27.71, 4), [0.72, 2, 5.93], i % 3 ? steel : frost, 0.24, [0, 0, a]);
    if (i % 3 === 0) {
      f.block(p(25.7, 14.21), [1.9, 4.12, 5], iron, 0.56, [0, 0, a]);
      f.block(p(25.7, 16.8), [1.64, 3.11, 0.56], amber, 0.21, [0, 0, a]);
    }
  }
  return f.finish();
}
function rotor() {
  const f = new Frame();
  f.drum([0, 0, 1], 7.14, 8.36, steel, 6.61, 24, axial);
  f.drum([0, 0, 6.27], 6.51, 3.5, petrol, 4.84, 24, axial);
  f.drum([0, 0, 7.93], 4.74, 3.1, orange, 1.81, 24, axial);
  for (let j = 0; j < 11; j++) {
    const a = (j * tau) / 11;
    const p = (r: number, b: number, z: number): Vec3 => [
      r * Math.cos(a + b),
      r * Math.sin(a + b),
      z,
    ];
    f.beam(p(5.4, 0, 1), p(14.3, 0.17, 0.56), 3.94, 2.29, steel);
    f.beam(p(13.47, 0.17, 0.6), p(20.91, 0.111, -0.43), 3.49, 2.78, ceramic);
    f.block(p(19.57, 0.14, 1.31), [1.03, 2.44, 0.63], ivory, 0.19, [0, 0, a]);
  }
  return f.finish();
}

function pylons() {
  const f = new Frame();
  for (const [x, y, z] of pods) {
    const k = Math.sign(z);
    const s = z - 34.5 * k,
      r = z - 58 * k;
    f.beam([x, y, s], [x + 7, y + 24, r], 14, 13, iron);
    f.beam([x, y, s], [x - 12, -72, 51 * k], 8, 9.72, steel);
    f.beam([x, y - 3, s], [x + 17, -65, 40 * k], 9, 7.55, ivory);
    f.beam([x - 7, y + 12, s], [x - 11, y + 31, r], 4, 6.86, vermilion);
    f.drum([x, y, s], 11, 25.34, petrol, 12, 18, across);
    f.drum([x + 13, y, s], 8.11, 4.21, orange, 8, 16, across);
    f.drum([x + 15, y, s], 6.61, 2.34, steel, 6.5, 16, across);
  }
  return f.finish();
}
export function engines(yard: Landing) {
  const places = pods.map(([x, y, z]) => moored(x, y, z, tau * 0.25));
  yard.add(cowl(), places);
  yard.add(pylons());
  const rotors = yard.add(
    rotor(),
    places.map((m) => m.slice()),
    2003,
    4580,
  );
  rotors.castShadow = false;
  let last = NaN;
  return (time: number, active: number) => {
    const phase = time * 2.43 + active * 7.85;
    if (last === phase) return;
    last = phase;
    for (const [i, item] of rotors.instances.entries()) {
      const z = pods[i][2];
      const angle = (phase * (1 + 0.058 * (i % 3)) + 1.83 * i) * Math.sign(z);
      item.model.set(multiply(places[i], transform(zero, [0, 0, angle])));
    }
    rotors.revision++;
  };
}
