import { multiply, surface, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  ceramic,
  coal,
  cobalt,
  concrete,
  Frame,
  frost,
  iron,
  ivory,
  type Landing,
  mast,
  orange,
  petrol,
  sides,
  steel,
  tau,
  yellow,
} from "./routes.ts";

export function envelope(u: number, v: number, skin = 0): Vec3 {
  const a = tau * u,
    h = -Math.cos(v * Math.PI);
  const r =
    (48 * (1 + 0.172 * h) * Math.sin(v * Math.PI) ** 0.91 + skin) *
    (0.987 - 0.017 * Math.cos(a * 16));
  return [r * Math.sin(a), h * 53 + 8, r * Math.cos(a)];
}

function basket() {
  const f = new Frame();
  f.drum([0, -58, 0], 8.41, 11.17, iron, 11.51, 20);
  f.drum([0, -64, 0], 7.66, 5.43, yellow, 8.42, 20);
  f.drum([0, -56, 0], 11, 6.14, orange, 11.43, 20);
  f.drum([0, -51, 0], 12, 5.26, coal, 13, 20);
  f.drum([0, -46, 0], 12, 5.51, petrol, 16, 20);
  f.drum([0, -44, 0], 16, 3.54, ivory, 17, 20);
  f.drum([0, -40.61, 0], 18, 4.11, steel, 21, 20);
  f.drum([0, 60, 0], 13, 5, petrol, 9, 20);
  f.drum([0, 64, 0], 7, 4.32, orange, 6.63, 16);
  f.drum([0, 67, 0], 4.31, 3.23, frost, 3.44, 16);
  for (const v of [0.275, 0.603]) {
    f.pipe(
      Array.from({ length: 97 }, (_, i) => envelope(i / 96, v, 0.47)),
      1.11,
      iron,
    );
  }
  for (let i = 0; i < 8; i++) {
    const u = i / 8,
      a = u * tau;
    const p = (r: number, y: number): Vec3 => [r * Math.sin(a), y, r * Math.cos(a)];
    const at: Vec3 = [0, a, 0];
    f.pipe(
      Array.from({ length: 20 }, (_, j) => envelope(u, 0.147 + 0.041 * j, 0.34)),
      0.68,
      steel,
    );
    f.beam(p(9, -59), envelope(u, 0.275, 0.64), 1.27, 1.13, iron);
    f.block(p(32, -29), [8.72, 7.66, 5.31], orange, 1.27, at);
    f.block(p(34, -29), [5.84, 3.57, 3.51], amber, 0, at);
    f.block(p(47, 22), [9.86, 8.41, 5.08], petrol, 1.26, at);
    f.block(p(49, 22), [6.81, 3.76, 3.1], frost, 0, at);
    if (i % 2 === 1) continue;
    f.beam(p(12, -46), p(23, -48), 3.14, 5.47, ceramic);
    f.block(p(21, -48), [8, 4.31, 11], cobalt, 1.03, at);
    f.block(p(26, -48), [4.17, 2.13, 3.28], amber, 0, at);
  }
  return f.finish();
}
function anchor() {
  const f = new Frame();
  f.drum([0, 14, 0], 52, 17, concrete, 51, 12);
  f.drum([0, 24, 0], 46, 4, iron, 44, 12);
  f.drum([0, 29, 0], 26, 8, petrol, 23, 12);
  f.drum([0, 34, 0], 24, 3.11, orange, 24, 16);
  f.drum([0, 39, 0], 16.35, 8.28, steel, 12, 12);
  f.drum([0, 44, 0], 11.51, 3.84, coal, 10, 12);
  f.drum([0, 86, 0], 3.93, 10.14, steel, 6.17, 16);
  for (const d of sides) {
    f.block([d * 33, 30, 0], [11, 11.61, 33], ivory, 1.49);
    f.block([d * 33, 33, 0], [12.14, 6.88, 34], cobalt, 1.43);
    f.block([d * 33, 38, 0], [10.14, 7.17, 19], orange, 1.28);
    f.beam([d * 33, 40, 0], [d * 3, 86, 0], 1.36, 1.48, iron);
    for (const k of sides) {
      f.beam([d * 5, 43, k * 4], [d * 2, 85, k * 3], 1.74, 1.81, steel);
      f.block([d * 21, 25, k * 31], [12, 6.14, 14], yellow, 2.18);
      f.drum([d * 21, 32, k * 31], 2, 11.97, iron, 1.29, 10);
      f.drum([d * 21, 39, k * 31], 1.44, 2.91, frost, 1.44, 10);
    }
  }
  return f.finish();
}

export function beacon(yard: Landing) {
  const [x, y, z] = mast;
  const place = transform(mast);
  const skin = yard.add(surface(96, 40, envelope, ivory), [place], 2012, 10700);
  const rig = yard.add(basket(), [place], 2001, 6430);
  yard.add(anchor(), [transform([x, 0, z])], 2006, 5100);
  let old = NaN;
  const offset = transform([0, 68, 0]);
  return (time: number) => {
    if (time === old) return;
    old = time;
    const tilt: Vec3 = [
      0.038 * Math.sin(0.475 * time),
      0.56 * Math.cos(0.138 * time),
      0.079 * Math.cos(time * 0.397),
    ];
    // Rotate around the common tether attachment, keeping the rope ends fixed.
    place.set(multiply(transform([x, y - 68, z], tilt), offset));
    skin.revision++;
    rig.revision++;
  };
}
