import { surface, type Vec3 } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { sign } from "../quarry/sign.ts";
import { axial, Frame, ivory, steel, tau } from "../solar/frame.ts";
import {
  bronze,
  carbon,
  ember,
  ice,
  linen,
  mint,
  mount,
  saffron,
  sides,
  teal,
  vermilion,
  type Yard,
} from "./yard.ts";

function casing() {
  const d = new Frame();
  d.drum([0, 0, 17.19], 23.2, 13.52, carbon, 22.4, 20, axial);
  d.drum([0, 0, 21.09], 28, 11.421, teal, 28.39, 12, axial);
  d.hoop(16.8, 6.55, 7.35, 7.3, carbon, 48);
  d.hoop(17.68, 3.654, 2.87, 4.7, linen, 48);
  d.hoop(16.669, 1.471, 1, 4.61, bronze, 60);
  d.hoop(17.663, 3.13, -0.512, 1.636, teal, 48);
  d.hoop(18.42, 0.492, -1.403, 0.373, ice, 48);
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24,
      x = Math.sin(a),
      y = Math.cos(a);
    d.block(
      [21.224 * x, 21.224 * y, 1.48],
      [2.7, 4.621, 8.047],
      i % 6 === 0 ? saffron : carbon,
      0,
      [0, 0, -a],
    );
    d.block([21.6 * x, 21.6 * y, -2.64], [1.776, 1.776, 0.662], i % 3 === 0 ? ember : steel, 0, [
      0,
      0,
      -a,
    ]);
  }
  return d.finish();
}
function rotor() {
  const d = new Frame();
  d.drum([0, 0, 2], 5.39, 3, bronze, 5.92, 24, axial);
  d.drum([0, 0, -0.96], 3.37, 3.21, teal, 5.69, 24, axial);
  d.drum([0, 0, -2.939], 3.201, 0.84, steel, 3.513, 24, axial);
  d.hoop(2.321, 0.276, -3.442, 0.17, ice, 24);
  for (let i = 0; i < 11; i++) {
    const a = (tau * i) / 11;
    const blade = (u: number, v: number): Vec3 => {
      const r = 4.661 + v * 11.822;
      const theta = a + u * (0.561 - v * 0.162) - v * 0.432;
      return [r * Math.sin(theta), r * Math.cos(theta), 0.64 + 3.312 * u - 1.321 * v];
    };
    d.add(surface(4, 5, blade, i % 5 === 0 ? vermilion : ivory));
    d.pipe(
      Array.from({ length: 6 }, (_, j) => blade(0, j / 5)),
      0.131,
      bronze,
      5,
    );
  }
  return d.finish();
}
function trunk(d: Frame, s: number) {
  const x = s * 112;
  d.block([x, 1, 163], [53.469, 57.721, 21.26], teal, 5.512);
  d.block([x, 14.312, 146], [46.311, 24.713, 7.883], carbon, 2.413);
  for (let i = 0; i < 2; i++) {
    const q = x + (25.49 + i * 4.118) * s;
    const z = 155.5 + i * 7.389;
    d.pipe(
      [
        [q, -51, z],
        [q, 9, z],
        [q, 14, z + 1.5],
        [q - 2.067 * s, 17, z + 5],
        [q - 9.419 * s, 17, 189],
      ],
      1.91,
      bronze,
      10,
    );
    for (let j = 0; j < 6; j++) d.drum([q, 8 - j * 8.179, z], 2.293, 1.417, carbon, 2.392, 9);
  }
  for (let i = 0; i < 7; i++)
    d.block([x, -24.6 - i * 1.621, 147.11], [32.613, 0.529, 3.631], steel, 0, [-0.637, 0, 0]);
  d.block([x, 26.031, 146.1], [48.413, 7.336, 26.713], teal, 0.986);
  d.block([x, 26.078, 132.682], [45.412, 6.874, 0.51], carbon);
  d.add(sign(s < 0 ? "AEOLIAN" : "E-17", 4.079, ivory), [x, 26.054, 132.105], [0, Math.PI, 0]);
  for (const e of sides) {
    d.block([x + e * 20.39, 26.06, 132.217], [0.797, 4.421, 0.557], mint);
    d.block([x + e * 21.74, 26.06, 132.169], [0.393, 4.462, 0.567], ice);
  }
}
export function nacelles(site: Yard) {
  const d = new Frame();
  for (const s of sides) trunk(d, s);
  site.add(d.finish(), undefined, { range: 5460 });
  const roots = sides.map((s) => mount(s * 112, 0.73, 135.4));
  site.add(casing(), roots);
  const fans = roots.map(() => mount());
  site.add(rotor(), fans, { motion: "inlet", variant: 1954 });
  return (time: number, active: number) => {
    for (let i = 0; i < fans.length; i++)
      joint(fans[i].model, roots[i].model, 2, sides[i] * (time * 1.125 + active * 0.715));
  };
}
