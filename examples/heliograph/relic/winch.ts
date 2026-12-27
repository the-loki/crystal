import { multiply, transform } from "@crystal/geometry";
import type { Collider } from "../flight/terrain.ts";
import {
  ash,
  axial,
  bone,
  chalk,
  Frame,
  iron,
  jade,
  ochre,
  ore,
  rust,
  sides,
  tau,
  world,
  type Yard,
  yaw,
} from "./yard.ts";

const axles = [
  [264, 805, -234, 1, 1],
  [-144, 802, -239, 0.94, -1],
  [260, 631, 241, 0.79, 1],
  [-142, 633, 241, 0.79, -1],
] as const;

export function winchHulls(hulls: Collider[]) {
  for (const [u, y, v, k, face] of axles) {
    hulls.push({ center: world(u - 15 * face, y, v), size: [92, 168 * k, 95 * k], yaw });
    for (const d of sides)
      hulls.push({
        center: world(u - 3 * face, y, v + 67 * k * d),
        size: [39, 105 * k, 39 * k],
        yaw,
      });
    for (const d of sides) {
      const height = d < 0 ? 318 : 191;
      hulls.push({
        center: world(u, y - height * 0.5, v + d * 79 * k),
        size: [14, height, 9],
        yaw,
      });
    }
  }
}

function wheel(fine: boolean) {
  const rim = fine ? 64 : 40;
  const f = new Frame();
  f.hoop(71, 11, 0, 14, iron, rim);
  for (const d of sides) {
    f.hoop(72, 11.5, d * 8, 3.8, ore, rim);
    f.hoop(70, 4, d * 9, 3, jade, rim);
    f.hoop(81, 3, d * 9, 3.5, rust, rim);
  }
  f.hoop(47, 2, 0, 9, ash, fine ? 48 : 28);
  f.drum([0, 0, 0], 26, 35, iron, 27, 36, axial);
  f.hoop(23, 3, 18, 2.2, ochre, 36);
  f.drum([0, 0, 20], 19, 13, jade, 16, 36, axial);
  f.drum([0, 0, 28], 12, 5.2, rust, 12, 20, axial);
  f.drum([0, 0, 31], 6.1, 5.6, ash, 6.1, 12, axial);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16,
      c = Math.cos(a),
      s = Math.sin(a);
    f.block([46 * c, 46 * s, 0], [53, 5, 11], i % 4 ? rust : ochre, 0, [0, 0, a]);

    f.beam(
      [25 * c, 25 * s, 0],
      [71 * Math.cos(a + 0.279), 71 * Math.sin(a + 0.279), 0],
      2.1,
      2.2,
      ash,
    );
    if (!fine) continue;
    f.block([46 * c, 46 * s, 5.7], [52, 1.1, 1.8], ore, 0, [0, 0, a]);
    f.drum([21.1 * c, 21.1 * s, 18.1], 1.77, 3.2, bone, 1.56, 6, axial);
    f.block([74 * c, 74 * s, 9.96], [6.3, 6.8, 2.1], i % 4 ? jade : chalk, 0, [0, 0, a]);
  }
  const mesh = f.finish();
  const v = mesh.vertices;
  // Static rust can use world coordinates. A winding drum needs its own texture space.
  for (let i = 0; i < v.length; i += 12) {
    v[i + 6] = v[i] + v[i + 2] * 0.35;
    v[i + 7] = v[i + 1] + v[i + 2] * 0.57;
  }
  return mesh;
}

function ropes(f: Frame) {
  for (const [u, y, v, k, face] of axles) {
    for (const d of sides) {
      const z = v + d * k * 79;
      const h = d < 0 ? 318 : 191;
      for (let i = -1; i < 2; i++) {
        f.drum([u + i * 3.1, y - h / 2, z], 1.32, h, iron, 1.32, 6);
      }
      f.block([u, y - h, z], [20, 17, 22], ore);
      f.block([u, y - h - 1, z], [21, 4.7, 23.1], ochre);
      f.beam([u, y - h - 2, z], [u - 58 * face, y - h - 39, v + d * 49], 7, 12, ash);
    }
    f.beam([u - 32 * face, y, v], [u - 98 * face, y, v], 35, 28, iron);
    for (const d of sides) {
      f.beam([u - 21 * face, y, v + 7 * d], [u - 69 * face, y - 121, v + 45 * d], 13, 12, rust);
      f.beam([u - 31 * face, y - 55, v + 28 * d], [u - 65 * face, y - 53, v + 27 * d], 7, 7, ochre);
      f.block([u - 27 * face, y, v + d * 16], [29, 14, 11], ash);
    }
  }
}
export function gear(yard: Yard, fine = true) {
  const frame = new Frame();
  ropes(frame);
  yard.add(frame.finish());
  const bearings = axles.map(([u, y, v, k, face]) =>
    transform(world(u, y, v), [0, yaw + (face * Math.PI) / 2, 0], k),
  );
  const rotors = yard.add(wheel(fine), bearings, 2101);
  rotors.castShadow = false;
  yard.animate((time, active) => {
    for (const [i, part] of rotors.instances.entries()) {
      // The drive takes up cable slack but no longer lifts the stranded cradle.
      const angle = 0.132 + i * 1.41 + Math.sin(time * 0.284 + 0.21 * i) * (0.044 + 0.391 * active);
      part.model = multiply(bearings[i], transform([0, 0, 0], [0, 0, angle]));
    }
    rotors.revision++;
  });
}
