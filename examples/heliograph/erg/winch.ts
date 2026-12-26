import { surface, type Vec3 } from "@crystal/geometry";
import { joint } from "../craft/joint.ts";
import { axial, Frame, iron, ivory, steel, tau } from "../solar/frame.ts";
import { bronze, carbon, ember, ice, mount, saffron, sides, teal, type Yard } from "./yard.ts";

function fan() {
  const d = new Frame();
  d.drum([0, 0, 0], 1.132, 2.636, teal, 1.737, 12, axial);
  d.drum([0, 0, -1.342], 0.749, 0.279, ice, 0.739, 12, axial);
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 9;
    d.add(
      surface(
        4,
        3,
        (u, v): Vec3 => {
          const r = 1.3 + v * 3.167,
            t = a - 0.713 * v + 0.438 * u;
          return [r * Math.sin(t), r * Math.cos(t), 0.85 * u - 0.916 * v];
        },
        i === 0 ? saffron : ivory,
      ),
    );
  }
  return d.finish();
}
function exhaust() {
  const d = new Frame();
  d.drum([0, 0, 4.532], 5.887, 5.576, carbon, 6.291, 14, axial);
  d.hoop(4.536, 1.357, 0, 4.661, bronze, 24);
  d.hoop(4.831, 0.831, -2.593, 1.03, iron, 24);
  d.hoop(4.99, 0.242, -3.113, 0.156, ember, 24);
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    d.block([5.912 * Math.sin(a), 5.912 * Math.cos(a), 0.687], [0.821, 0.741, 4.191], teal, 0, [
      0,
      0,
      -a,
    ]);
  }
  return d.finish();
}

function rails() {
  const d = new Frame();
  for (const s of sides) {
    d.block([s * 17.481, 11.07, 6.1], [3.826, 0.647, 68.6], iron);
    d.block([s * 19.272, 13.561, 6.1], [0.186, 0.21, 68.6], saffron);
    for (let i = 0; i < 16; i++)
      d.block([s * 19.272, 12.435, 4.54 * i - 27.914], [0.186, 2.419, 0.19], steel);
    d.pipe(
      [
        [s * 17, 9.1, -59],
        [s * 22, 14.2, -23],
        [s * 21.74, 11.942, 42],
        [s * 9.41, 13.6, 65],
      ],
      0.43,
      bronze,
    );
    d.beam([s * 10.567, 12.948, 52], [s * 27.668, 22.199, 59.684], 1.316, 1.769, carbon);
    d.beam([s * 10.567, 10.668, 42], [s * 26.667, 21.316, 58.913], 0.638, 1.24, saffron);
    d.pipe(
      [
        [s * 18.992, 11.438, -17.713],
        [s * 26.8, 22.381, 59.493],
        [s * 4.341, 18.564, 82.69],
      ],
      0.206,
      carbon,
    );
    d.drum([s * 27.754, 23.03, 59.86], 0.712, 1.717, ember, 0.677, 8);
    d.block([s * 16.853, 18.637, -39.154], [1.887, 0.541, 33.818], bronze);
    for (let i = 0; i < 6; i++)
      d.block([s * 17.3, 21.617, -51.41 + i * 4.974], [1, 5.56, 0.426], iron, 0, [
        0,
        0,
        -s * 0.169,
      ]);
    d.beam([s * 16.841, 12.885, -49.666], [s * 28.141, 36.337, -59.003], 1.213, 1.854, teal);
    d.pipe(
      [
        [s * 14.88, 13.047, -34.572],
        [s * 28.074, 36.33, -59],
        [s * 7.555, 9.341, -80.122],
      ],
      0.313,
      steel,
    );
    d.block([s * 28.141, 36.3, -59], [1.86, 2.671, 1.92], ice);
  }
  return d.finish();
}

export function steering(site: Yard, anchor: Float32Array) {
  const pods = sides.map(() => mount()),
    props = sides.map(() => mount());
  const options = { variant: 1954, anchor };
  site.add(exhaust(), pods, { ...options, motion: "cowl", range: 2365 });
  site.add(fan(), props, { ...options, motion: "screw", range: 947 });
  site.add(rails(), [{ model: anchor }], { ...options, motion: "rails", range: 1018 });
  return (time: number) => {
    for (let i = 0; i < 2; i++) {
      joint(pods[i].model, anchor, 2, 0, sides[i] * 7.19, 4.036, -83.257);
      joint(props[i].model, pods[i].model, 2, time * 7.12 * sides[i]);
    }
  };
}
