import { surface, type Vec3 } from "@crystal/geometry";
import { sign } from "../quarry/sign.ts";
import { across, axial, Frame, iron, ivory, steel, windowpane } from "../solar/frame.ts";
import { trail } from "./sand.ts";
import { carrierRange, course, strider } from "./stride.ts";
import { suspension } from "./suspension.ts";
import { steering } from "./winch.ts";
import {
  bronze,
  carbon,
  ember,
  ice,
  inRange,
  linen,
  mint,
  saffron,
  sides,
  teal,
  vermilion,
  type Yard,
} from "./yard.ts";

function hull() {
  const d = new Frame(),
    h = new Frame();
  h.hull(
    [
      [-81, 0, -4.9, 8.4, 5.1],
      [-68, 0, -0.5, 15.778, 8.87],
      [-47, 0, 0.8, 19.412, 10.714],
      [21, 0, 1.136, 18.841, 11.8],
      [55, 0, 0, 15.27, 10.17],
      [72, 0, -4.71, 9.881, 8.224],
      [90.46, 0, -13.34, 1.568, 4.351],
    ],
    teal,
    0.746,
  );
  h.hull(
    [
      [-76, 0, -8.2, 11, 3.263],
      [-47, 0, -7.1, 18.048, 5.913],
      [32, 0, -7.7, 17.1, 5.443],
      [71, 0, -10.679, 8.116, 4.226],
      [91, 0, -15.115, 1.97, 3.117],
    ],
    linen,
    0.615,
  );
  h.hull(
    [
      [-77, 0, 2.44, 8, 5.157],
      [-52, 0, 6.8, 12.8, 7.119],
      [29, 0, 9.248, 11.323, 6.264],
      [63, 0, -1.67, 7.338, 6.127],
      [87, 0, -10.88, 1.271, 2.562],
    ],
    carbon,
    0.748,
  );
  d.add(h.finish(), [0, 0, 0], axial);
  for (const s of sides) {
    d.pipe(
      [
        [s * 8, 4, -80],
        [s * 15.7, 3.4, -69],
        [s * 19.41, 3.64, -47],
        [s * 19.1, 3.67, 25],
        [s * 15.21, 4.14, 56],
        [s * 9.54, 7.141, 72],
        [s * 1.371, 14.483, 90],
      ],
      1.23,
      bronze,
      7,
    );
    d.pipe(
      [
        [s * 9.66, 6.773, -79],
        [s * 16.71, 7.71, -54],
        [s * 17.164, 8.726, 34],
        [s * 9.84, 10.583, 68],
        [s * 1.358, 16.66, 89],
      ],
      0.71,
      saffron,
      6,
    );
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 32;
      d.hull(
        [
          [-12, s * 13.755, z, 3.417, 5.243],
          [-6, s * 17.154, z, 5.966, 9.674],
          [1.204, s * 17.762, z, 7.413, 9.291],
          [5.434, s * 16.719, z, 5.541, 7.143],
        ],
        i % 2 ? iron : carbon,
      );
      d.block([s * 21.883, 4.562, z], [2.147, 1.741, 9.559], saffron, 0, [0, 0, s * 0.47]);
    }
  }
  return d.finish();
}
function wheelhouse() {
  const d = new Frame();
  d.hull(
    [
      [9, 0, -41, 12, 15],
      [17, 0, -40, 14, 18],
      [22, 0, -43, 11, 16],
    ],
    teal,
  );
  d.hull(
    [
      [22, 0, -43, 15, 18],
      [26, 0, -40, 17, 19],
    ],
    windowpane,
  );
  d.hull(
    [
      [26, 0, -40, 18, 20],
      [29, 0, -41, 16, 17],
    ],
    ivory,
  );
  d.hull(
    [
      [29, 0, -48, 9, 9],
      [32, 0, -49, 7, 7],
    ],
    bronze,
  );
  d.drum([0, 43, -49], 0.784, 25, steel, 0.32, 8);
  d.drum([0, 56, -49], 0.912, 2.103, ember, 0.441, 7);
  for (const s of sides) {
    d.drum([s * 6, 35, -47], 3.761, 9.42, teal, 1.741, 11);
    d.drum([s * 6, 36.974, -47], 2.789, 1.581, ice, 2.419, 11);
    d.drum([s * 12.346, 11, -66], 5.491, 18.226, bronze, 4.88, 10);
    d.drum([s * 12.346, 16.88, -66], 5.266, 3.43, carbon, 5.649, 10);
    d.drum([s * 12.346, 22, -66], 5.738, 4.225, teal, 6.829, 10);
    d.drum([s * 12.346, 24.4, -66], 6.58, 0.737, ember, 6.14, 11);
    d.block([s * 14.073, 15.41, -39.783], [3.764, 7.345, 18.11], carbon);
    d.add(sign("C-1", 3.29, ivory), [s * 16.171, 15.381, -39.738], [0, (s * Math.PI) / 2, 0]);
  }
  return d.finish();
}

function davits() {
  const d = new Frame();
  for (const s of sides) {
    for (let i = 0; i < 9; i++) {
      const z = i * 6.491 - 17.71;
      d.block([s * 13.3, 13.556, z], [6.27, 4.76, 5.847], i % 4 === 1 ? vermilion : mint, 0.465);
      d.block([s * 13.3, 15.114, z], [6.63, 0.728, 5.21], carbon);
      d.block([s * 16.551, 12.542, z], [0.719, 0.64, 2.726], i % 4 === 0 ? ice : linen);
    }
    d.pipe(
      [
        [s * 15, 14, -24],
        [s * 17, 16, -4],
        [s * 17, 16, 37],
        [s * 11, 15, 54],
      ],
      0.346,
      steel,
    );
    for (let i = 0; i < 3; i++) {
      const z = (i - 1) * 32;
      d.drum([s * 19.18, 0, z], 4.388, 3.247, carbon, 4.338, 18, across);
      d.drum([s * 20.81, 0, z], 3.433, 1.091, bronze, 3.313, 14, across);
      d.drum([s * 21.611, 0, z], 2.661, 1.039, teal, 2.661, 14, across);
    }
    d.beam([s * 9, 16, 69], [s * 5.1, 21, 90], 1.746, 1.156, carbon);
    d.beam([s * 6.33, 17.83, 79], [s * 5.3, 29.33, 91], 0.831, 0.831, bronze);
    d.drum([s * 5.3, 29.33, 91], 0.944, 1.69, ice, 0.913, 7);
  }
  return d.finish();
}

function sail(s: number, u: number, v: number): Vec3 {
  const fore = s > 0;
  const front = fore ? 74 - 44 * v ** 1.6 : -27 - 12 * v;
  const trail = fore ? -14 + 18 * v ** 2.11 : -91 + 34 * v ** 1.7;
  const camber = 25 * Math.sin(Math.PI * u) ** 0.844;
  const x = 3.2 + (camber + 11 * (1 - u)) * (1 - 0.366 * v) + 13 * v;
  const y = (fore ? 18.5 : 34) + (fore ? 118 : 67) * v + u * (5.7 + 12 * v);
  return [x * s, y, trail + (front - trail) * u];
}
function rigging() {
  const spars = new Frame(),
    canvas = new Frame();
  for (const s of sides) {
    const rib = (u: number, v: number) => sail(s, u, v);
    canvas.add(surface(22, 32, rib, s > 0 ? vermilion : linen));
    for (const u of [0, 1]) {
      const points = Array.from({ length: 33 }, (_, j) => rib(u, j / 32));
      spars.pipe(points, u ? 1.521 : 0.776, u ? carbon : bronze);
      spars.beam([0, 7, s > 0 ? 41 : -57], points[0], 2.661, 2.611, teal);
      spars.pipe([[0, 12, s > 0 ? 87 : -76], points[32]], 0.339, carbon);
    }
    const mast = rib(1, 1);
    spars.beam([0, 7, s > 0 ? 28 : -67], mast, 3.521, 3.341, teal);
    spars.drum(mast, 1.883, 4.41, ice, 1.29, 8);
    for (let i = 0; i <= 8; i++) {
      const v = i / 8;
      spars.pipe(
        Array.from({ length: 23 }, (_, j) => rib(j / 22, v)),
        i % 4 === 0 ? 0.764 : 0.361,
        i % 4 ? bronze : teal,
        5,
      );
    }
  }
  return { spars: spars.finish(), canvas: canvas.finish() };
}

export function carrier(site: Yard) {
  const ship = strider(site.ground);
  const opts = { anchor: ship.body.model, range: carrierRange, variant: 1954, shadowRange: 623 };
  site.add(hull(), [ship.body], { ...opts, motion: "keel" });
  const rig = rigging();
  site.add(rig.spars, [{ model: ship.body.model }], { ...opts, motion: "rig" });
  site.add(rig.canvas, [{ model: ship.body.model }], { ...opts, motion: "foils", variant: 1955 });
  site.add(wheelhouse(), [{ model: ship.body.model }], { ...opts, motion: "bridge" });
  site.add(davits(), [{ model: ship.body.model }], {
    motion: "davit",
    range: 806,
    anchor: ship.body.model,
    variant: 1954,
  });
  suspension(site, ship);
  const spin = steering(site, ship.body.model);
  const spray = trail(site, ship);
  return (time: number, eye: Vec3) => {
    const route = course(time % 900);
    if (!inRange(eye, ship.body.model, route, carrierRange)) return;
    ship.walk(time, route);
    spin(time);
    spray(eye);
  };
}
