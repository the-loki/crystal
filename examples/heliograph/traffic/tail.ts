import { surface, type Vec3 } from "@crystal/geometry";
import {
  across,
  amber,
  ceramic,
  coal,
  cobalt,
  Frame,
  frost,
  iron,
  ivory,
  type Landing,
  orange,
  petrol,
  sides,
  steel,
  tau,
  vermilion,
} from "./routes.ts";

function blade(f: Frame, cap: Frame, sign: number, rudder: boolean, far: boolean) {
  const sweep = rudder ? 62 : 47;
  const reach = rudder ? 109 : 103;
  const dihedral = rudder ? 0.362 : 1.509;
  const c = Math.cos(dihedral),
    s = Math.sin(dihedral);
  const profile = (u: number, v: number, offset = 0): Vec3 => {
    const a = -sign * u * tau;
    const chord = 41 - 22 * v;
    const y = reach * v;
    const h = (6.61 - 3.96 * v) * Math.sin(a) * (0.86 + 0.24 * Math.cos(a)) + offset;
    return [
      -209 - sweep * v + chord * Math.cos(a),
      11 + c * y - s * h,
      sign * (28 + s * y + c * h),
    ];
  };
  f.add(surface(far ? 12 : 32, far ? 4 : 10, profile));
  cap.add(
    surface(
      far ? 12 : 32,
      1,
      (u, v) => {
        const [x, y, z] = profile(u, 1);
        return [
          x + (-209 - sweep - x) * v,
          y + (11 + c * reach - y) * v,
          z + ((28 + s * reach) * sign - z) * v,
        ];
      },
      ivory,
    ),
  );
}
function sockets(f: Frame, side: number) {
  const mount = [-206, 22, side * 48] as const;
  f.drum(mount, 10, 52, iron, 10, 22, across);
  f.drum([-209, 22, side * 48], 11.2, 21, vermilion, 11, 22, across);
  f.drum([-227, 22, side * 48], 11, 6.61, steel, 11, 22, across);
  f.drum([-234, 22, side * 48], 8.18, 6.7, coal, 7, 20, across);
  f.drum([-238, 22, side * 48], 5.41, 4.8, cobalt, 5.41, 20, across);
  f.drum([-241, 22, side * 48], 3.31, 1.89, amber, 3.31, 20, across);
  f.beam([-192, 34, side * 45], [-254, 104, side * 64], 2.6, 2.13, ceramic);
  f.beam([-206, 20, side * 51], [-243, 37, side * 97], 2.8, 1.83, steel);
  f.block([-271, 113, side * 66.5], [42.31, 3.71, 7.31], iron, 1.1);
  f.block([-272, 115.26, side * 66.5], [29, 2.18, 6.78], orange, 0.78);
  f.block([-282, 116.47, side * 66.5], [6.67, 1.6, 4.16], frost, 0.41);
  f.block([-265, 15, side * 131.6], [23, 5.11, 4], petrol, 1);
  f.block([-275, 15, side * 133.7], [4.81, 2.9, 1.52], side > 0 ? amber : frost, 0.51);
  f.beam([-285, 89, side * 50], [-276, 45, side * 46], 2.11, 2.73, iron);
  f.beam([-276, 45, side * 46], [-265, 15, side * 58], 3.17, 2.72, steel);
  f.beam([-285, 89, side * 50], [-268, 99, side * 61], 2.13, 2.7, ivory);
}
export function fins(yard: Landing, far = false) {
  const foil = new Frame(),
    flange = new Frame();
  for (const k of sides) {
    blade(foil, flange, k, false, far);
    blade(foil, flange, k, true, far);
    if (!far) sockets(flange, k);
  }
  yard.add(foil.finish(), undefined, 2002);
  yard.add(flange.finish());
}
