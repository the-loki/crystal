import { across, Frame, iron, steel, tau } from "../solar/frame.ts";
import { carrierRange, knee, shank, type strider } from "./stride.ts";
import { bronze, carbon, ice, linen, saffron, sides, teal, vermilion, type Yard } from "./yard.ts";

function hip() {
  const d = new Frame();
  d.drum([0, 0, 0], 5.441, 10.496, bronze, 5.441, 12, across);
  d.hull(
    [
      [1, 0, 0, 5, 4],
      [7, 0, 0, 5.522, 6.73],
      [knee - 6, 0, 0, 4.166, 4.864],
      [knee, 0, 0, 3.712, 3.712],
    ],
    carbon,
  );
  d.hull(
    [
      [3, 0, 0, 5.41, 3.4],
      [7, 0, 0, 5.877, 4.3],
      [knee - 9, 0, 0, 4.691, 3.511],
      [knee - 4, 0, 0, 4.113, 2.835],
    ],
    saffron,
  );
  for (const s of sides) {
    d.beam([0, 4, s * 5.045], [0, knee - 5, s * 4.338], 2.12, 2.174, bronze);
    d.block([s * 5.213, 12, 0], [0.841, 6.92, 3.781], teal, 0, [0, 0, s * 0.046]);
  }
  return d.finish();
}
function shin() {
  const d = new Frame();
  d.drum([0, 0, 0], 5.484, 11.844, carbon, 5.484, 14, across);
  d.hull(
    [
      [0, 0, 0, 4.6, 3.721],
      [5, 0, 0, 4.889, 5.164],
      [19, 0, 0, 3.861, 4.861],
      [23, 0, 0, 3.181, 3.167],
    ],
    teal,
  );
  d.hull(
    [
      [3, 0, 0, 5.381, 3.72],
      [7, 0, 0, 5.423, 4.917],
      [16, 0, 0, 4.881, 4.512],
      [20, 0, 0, 4.4, 3.6],
    ],
    linen,
  );
  d.drum([0, 37, 0], 2.673, 34, steel, 2.622, 12);
  d.drum([0, shank - 7.2, 0], 3.637, 8.227, bronze, 4.163, 10);
  d.drum([0, shank - 2.7, 0], 4.742, 3.311, carbon, 3.639, 10);
  for (const s of sides) {
    d.drum([s * 6.266, 0, 0], 3.712, 1.116, saffron, 3.712, 12, across);
    d.drum([s * 6.892, 0, 0], 2.314, 0.556, carbon, 2.314, 12, across);
    d.beam([0, 11, s * 5.23], [0, shank - 6, s * 3.179], 1.376, 1.206, iron);
  }
  return d.finish();
}
function shoe() {
  const d = new Frame();
  d.hull(
    [
      [-0.711, 0, 0, 4.62, 6.693],
      [0.882, 0, 0, 4.92, 7.31],
      [2.121, 0, 0, 4.611, 5.2],
    ],
    carbon,
  );
  d.drum([0, 2.56, 0], 4.137, 1.5, teal, 4.668, 10);
  for (const s of sides) {
    d.block([s * 4.236, 0.898, 0], [1.994, 1.686, 10.391], saffron);
    d.block([s * 2.641, 0.362, 5.976], [2.54, 1.354, 3.68], bronze, 0, [0, s * 0.172, 0]);
  }
  return d.finish();
}
function pistons() {
  const d = new Frame();
  for (const s of sides) {
    for (let i = 0; i < 5; i++) {
      d.block([s * (5.341 - i * 0.156), 7.7 + i * 1.717, 0], [0.35, 0.629, 5.813], carbon, 0, [
        0,
        0.35,
        s * 0.09,
      ]);
    }
    d.drum([s * 7.076, 0, 0], 1.08, 0.77, ice, 1.08, 12, across);
    d.drum([s * 3.143, 40, 0], 0.397, 23.4, steel, 0.397, 7);
    d.drum([s * 3.143, 24, 0], 0.847, 11.444, vermilion, 0.847, 7);
  }
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const a = (i * tau) / 9;
      d.drum(
        [s * 6.91, 2.97 * Math.sin(a), 2.97 * Math.cos(a)],
        0.294,
        0.515,
        steel,
        0.284,
        6,
        across,
      );
    }
    d.beam([0, 22, s * 4.12], [0, 48, s * 3.147], 1.733, 1.528, carbon);
    d.beam([0, 26, s * 5.074], [0, 36, s * 4.761], 0.689, 0.413, saffron);
    d.block([s * 3.348, 41, 0.476], [1.294, 5.345, 3.37], carbon);
    d.block([s * 4.212, 41, 0.479], [0.544, 3.812, 2.247], saffron);
    d.block([s * 4.512, 41, 0.433], [0.229, 1.819, 0.629], ice);
  }
  d.drum([0, 47.163, 0], 4.441, 4.331, teal, 4.132, 12);
  d.drum([0, 52.1, 0], 4.534, 2.38, iron, 4.56, 12);
  for (let i = 0; i < 4; i++) d.drum([0, 55 + i * 1.073, 0], 4.639, 0.628, teal, 4.428, 12);
  for (let i = 0; i < 3; i++) d.drum([0, 20 + i * 1.77, 0], 3.687, 1.246, iron, 3.632, 12);
  return d.finish();
}
export function suspension(site: Yard, ship: ReturnType<typeof strider>) {
  const { legs, body } = ship;
  const options = { anchor: body.model, range: carrierRange, variant: 1954, shadowRange: 623 };
  site.add(
    hip(),
    legs.map((l) => l.upper),
    { ...options, motion: "thigh" },
  );
  site.add(
    shin(),
    legs.map((l) => l.lower),
    { ...options, motion: "shank" },
  );
  site.add(
    shoe(),
    legs.map((l) => l.pad),
    { ...options, motion: "pad", range: 3790 },
  );
  site.add(
    pistons(),
    legs.map((l) => ({ model: l.lower.model })),
    { anchor: body.model, variant: 1954, motion: "piston", range: 672 },
  );
}
