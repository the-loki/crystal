import { transform, type Vec3 } from "@crystal/geometry";
import { courierAt, lanes } from "./flights.ts";
import {
  amber,
  axial,
  ceramic,
  coal,
  cobalt,
  Frame,
  frost,
  glass,
  iron,
  ivory,
  type Landing,
  orange,
  petrol,
  sides,
  steel,
  vermilion,
  yellow,
} from "./routes.ts";
import { trace, vapour, wake } from "./wake.ts";

function wings(f: Frame, d: number) {
  const foil = new Frame();
  foil.hull(
    [
      [2, d * -0.86, -1.13, 1.91, 10.02],
      [9, 0, -2.24, 1.53, 8.14],
      [14, d * -0.24, -2.63, 1.07, 6.33],
      [22.72, d * -1.83, -5.53, 0.54, 2.38],
    ],
    ivory,
  );
  foil.hull(
    [
      [14, d * -0.23, -2.77, 1.14, 6.41],
      [18.13, d * -0.94, -4.41, 0.97, 4.87],
    ],
    orange,
  );
  foil.hull(
    [
      [20, d * -1.34, -4.86, 0.81, 3.63],
      [23, d * -1.89, -5.57, 0.62, 2.48],
    ],
    petrol,
  );
  f.add(foil.finish(), [0, 0, 0], [0, 0, (-d * Math.PI) / 2]);
  f.beam([d * 13, 0.68, -6.31], [d * 20, 1.77, -6.56], 1.37, 0.88, steel);
  f.hull(
    [
      [1.26, d * 18, -5.41, 0.91, 3.21],
      [3.57, d * 19.4, -6.86, 0.69, 2.43],
      [7.42, d * 21.61, -9.13, 0.42, 1.38],
    ],
    vermilion,
  );
  f.hull(
    [
      [5.64, d * 20.5, -8.13, 0.66, 1.91],
      [6.52, d * 21.1, -8.69, 0.63, 1.83],
    ],
    ivory,
  );
  f.block([d * 23, 1.96, -5.71], [1.41, 1.7, 5.82], petrol);
  f.block([d * 23.58, 2.11, -4.51], [0.61, 0.91, 2.21], d > 0 ? amber : frost);
  f.hull(
    [
      [0.13, d * 4.54, -6.51, 1.01, 4.21],
      [3.76, d * 6.61, -8.87, 0.83, 3.21],
      [7.14, d * 8.61, -10.82, 0.53, 2.12],
    ],
    petrol,
  );
  f.hull(
    [
      [4.74, d * 7.16, -9.46, 0.84, 2.97],
      [6.36, d * 8.15, -10.44, 0.73, 2.62],
    ],
    yellow,
  );
  f.block([d * 8.61, 7.11, -11.81], [1.06, 0.67, 1.71], amber);
}

function nacelle(f: Frame, d: number) {
  const x = 10.54 * d;
  f.drum([x, -0.57, -1], 3.34, 18.3, petrol, 3.57, 12, axial);
  f.drum([x, -0.57, 7.5], 3.81, 3.23, yellow, 3.74, 12, axial);
  f.drum([x, -0.57, 9.11], 3.33, 0.68, steel, 3.19, 12, axial);
  f.drum([x, -0.57, 9.49], 2.86, 0.37, coal, 2.81, 12, axial);
  f.drum([x, -0.57, 9.96], 1.61, 1.49, cobalt, 0.73, 12, axial);
  f.drum([x, -0.57, -7.54], 3.71, 3.54, vermilion, 3.76, 12, axial);
  f.drum([x, -0.57, -10.61], 2.97, 4.44, steel, 3.43, 12, axial);
  f.drum([x, -0.57, -12.71], 2.88, 1.63, coal, 3.03, 12, axial);
  f.drum([x, -0.57, -13.44], 2.51, 0.49, frost, 2.72, 12, axial);
  f.drum([x, -0.57, -13.91], 1.62, 0.93, iron, 1.84, 12, axial);
  f.drum([x, -0.57, -14.36], 0.82, 0.56, amber, 0.91, 10, axial);
  for (let j = 0; j < 5; j++) {
    const a = (j - 2) * 0.48;
    const cosmetic = (r: number, z: number): Vec3 => [
      x + d * r * Math.cos(a),
      -0.57 + r * Math.sin(a),
      z,
    ];
    f.block(cosmetic(3.53, 0.14), [0.87, 1.36, 10.11], j === 0 || j === 4 ? steel : ceramic, 0, [
      0,
      0,
      a * d,
    ]);
    f.block(cosmetic(3.94, -1.36), [0.51, 0.88, 5.61], j === 2 ? orange : iron, 0, [0, 0, a * d]);
    f.beam(cosmetic(1.3, 9.77), cosmetic(2.87, 9.37), 0.38, 0.51, steel);
    f.block(cosmetic(3.14, -11.31), [0.56, 0.91, 3.32], iron, 0, [0, 0, a * d]);
  }
  f.block([x, 2.47, -1.87], [3.87, 1.49, 11.09], ivory);
  f.block([x, 3.15, -3.13], [2.53, 0.73, 5.37], iron);
  for (let j = 0; j < 3; j++) f.block([x, 3.61, -4.61 + j * 1.56], [2.17, 0.37, 0.68], steel);
}
function airframe() {
  const f = new Frame();
  f.hull(
    [
      [-2.71, 0, 2, 3.57, 10.31],
      [-1.27, 0, 2.6, 5.46, 13.61],
      [1.43, 0, 3, 5.61, 13.14],
      [3.68, 0, 2.71, 3.21, 11.28],
    ],
    yellow,
    0.71,
  );
  f.hull(
    [
      [-1.41, 0, 7.33, 4.81, 8.93],
      [0.73, 0, 7.51, 5.31, 9.54],
      [1.51, 0, 8.64, 5, 8.32],
    ],
    petrol,
    0.77,
  );
  f.hull(
    [
      [1.51, 0, 10, 4.91, 6.51],
      [2.47, 0, 9.13, 4.63, 7.11],
      [4.23, 0, 6.78, 3.51, 5.4],
    ],
    glass,
    0.66,
  );
  f.hull(
    [
      [3.74, 0, 6, 4.07, 6.68],
      [5, 0, 5, 3.41, 5.49],
    ],
    ivory,
    0.57,
  );
  f.block([0, -0.63, 16.97], [3.84, 0.72, 0.91], frost);
  f.block([0, 1.64, -7.97], [6.16, 3.21, 7.91], steel);
  f.block([0, 3.31, -7.82], [4.71, 1.77, 6.8], orange);
  f.block([0, 2.07, -12], [5.34, 2.18, 0.74], iron);
  f.block([0, 2.11, -12.39], [4.24, 0.67, 0.44], frost);
  f.block([0, 5.19, 2.14], [2.87, 0.89, 3.77], petrol);
  f.block([0, 5.67, 2.14], [1.21, 0.53, 2.67], amber);
  f.block([0, -4.7, -1.82], [8.11, 5.36, 18.16], cobalt);
  f.block([0, -4.61, -10.93], [7.73, 4.73, 1.21], iron);
  f.block([0, -5.93, -11.61], [4.76, 0.82, 0.64], amber);
  for (const d of sides) {
    wings(f, d);
    nacelle(f, d);
    f.block([d * 4, -4.7, -1.21], [0.76, 4.6, 16], petrol);
    for (let j = 0; j < 3; j++)
      f.block([d * 4.21, -4.47, -8 + j * 6.67], [0.87, 6.74, 1.23], ceramic);
    f.block([d * 2.67, -4.41, -11.6], [0.74, 5.91, 0.73], steel);
    f.beam([d * 3.47, 1.57, 16.19], [d * 2.24, 4.51, 11.69], 0.6, 0.67, iron);
  }
  return f.finish();
}

export function couriers(yard: Landing) {
  const gliders = yard.add(airframe(), [], 2013, 4600);
  const trails = wake(yard);
  const orders = lanes.map((lane) => ({
    lane,
    fleet: Array.from({ length: lane.planes }, (_, i) => ({
      model: transform(),
      exhaust: vapour(),
      motionId: `cargo-${lane.id}-${i}`,
    })),
  }));
  return (eye: Vec3, time: number) => {
    gliders.instances.length = 0;
    trails.instances.length = 0;
    for (const { lane, fleet } of orders) {
      if (Math.abs(eye[0] - lane.origin[0]) > 6800 || Math.abs(eye[2] - lane.origin[2]) > 6800)
        continue;
      for (const [wing, item] of fleet.entries()) {
        const { position, rotation } = courierAt(lane, time, wing);
        const dx = eye[0] - position[0],
          dy = eye[1] - position[1],
          dz = eye[2] - position[2];
        if (dx * dx + dy * dy + dz * dz > 4600 ** 2) continue;
        item.model.set(transform(position, rotation));
        gliders.instances.push(item);
        if (dx * dx + dy * dy + dz * dz < 4100 ** 2) {
          trace(item.exhaust, lane, time, wing, item.model);
          trails.instances.push(...item.exhaust);
        }
      }
    }
    gliders.revision++;
    trails.revision++;
    return gliders.instances;
  };
}
