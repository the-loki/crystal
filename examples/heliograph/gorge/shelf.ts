import {
  across,
  amber,
  ceramic,
  coal,
  concrete,
  enamel,
  Frame,
  iron,
  ivory,
  marine,
  model,
  orange,
  sides,
  signal,
  steel,
  tau,
  windowpane,
  type Yard,
} from "./alignment.ts";

function corridor(f: Frame) {
  f.block([-622, 374, -145], [221, 17, 79], concrete);
  f.block([-620, 380, -142], [224, 7, 86], iron);
  f.block([-614, 376, -97], [198, 4, 19], ceramic);
  for (const [x, v] of [
    [-709, -117],
    [-672, -171],
    [-604, -117],
    [-575, -166],
    [-534, -139],
  ]) {
    f.block([x, 331, v], [31, 85, 31], concrete);
    f.block([x, 364, v], [36, 11.6, 36], steel);
    f.block([x, 355, v], [34, 6.5, 34], enamel);
  }
  f.hull(
    [
      [382, -624, -153, 106, 34],
      [394, -626, -153, 103, 32],
      [397, -626, -153, 101, 30],
    ],
    marine,
  );
  f.block([-617, 398, -152], [211, 6, 68], windowpane);
  f.block([-618, 404, -152], [212, 6, 73], ivory);
  f.block([-632, 409, -159], [181, 6, 49], enamel);
  f.block([-618, 410, -144], [111, 14, 29], iron);
  f.block([-618, 417, -144], [117, 4, 32], steel);
  for (let j = 0; j < 14; j++) {
    const x = -720 + j * 15;
    f.block([x, 391, -182], [4, 28, 9], j % 3 ? steel : orange);
    f.block([x, 388, -125], [3.16, 29, 17.54], steel);
    f.block([x, 396, -114], [3.52, 14.7, 4.23], j % 6 ? ivory : signal);
    f.block([x, 398, -111], [1.67, 1.32, 2.09], amber);
    if (j % 2 === 0) f.block([x, 404, -186], [7.5, 1.12, 6.1], orange);
  }
  for (const k of sides) {
    f.block([-550, 383, -176 + k * 7], [29, 46.5, 5], enamel);
    f.block([-560, 365, -189 + k * 15], [5.7, 22.74, 5.4], iron);
    f.beam([-554, 365, -189 + k * 15], [-520, 393, -189 + k * 15], 4.9, 5.22, steel);
  }
  f.block([-534, 399, -180], [59, 17, 22], iron);
  f.block([-519, 399, -180], [55, 10, 23.6], windowpane);
  f.block([-534, 407, -180], [62, 3.1, 25], ivory);
}

function transfer(f: Frame) {
  f.block([-708, 408, -89], [39, 99, 66], concrete);
  f.block([-709, 445, -89], [43, 19, 71], coal);
  f.block([-710, 451, -89], [46, 6, 73], windowpane);
  f.block([-708, 457, -89], [51, 7, 74], enamel);
  f.block([-716, 462, -88], [32, 7, 52], steel);
  f.block([-716, 466, -88], [35, 3.47, 57], ivory);
  f.block([-712, 433, -65], [51, 4, 73], iron);
  f.block([-712, 433, -84], [54, 3.4, 70], orange);
  f.block([-725, 444, -70], [28, 9, 39], marine);
  for (let n = 0; n < 5; n++) {
    const v = -63 - n * 13;
    f.block([-686, 405, v], [7.4, 52, 5.8], n % 2 ? steel : marine);
    f.block([-685, 440, v], [8.7, 22, 6.2], ivory, 0.65);
    f.block([-701, 464, v], [7.3, 9.29, 5.4], iron);
  }
  for (const k of sides) {
    f.beam([-693 + 12 * k, 430, -108], [-693 + 12 * k, 385, -143], 6, 6.1, iron);
    f.block([-698 + 7 * k, 427, -117], [8, 37, 24], orange, 0.74);
  }
}
function service(f: Frame) {
  for (let n = 0; n < 3; n++) {
    const u = -691 + n * 48;
    f.block([u, 408, -142], [38, 18.4, 31], steel, 0.81);
    f.block([u, 416, -142], [41, 7, 32], enamel);
    f.block([u, 420, -142], [39, 2.61, 31], ivory);
    f.block([u, 422, -133], [15, 4, 12], orange);
    f.block([u, 424, -133], [16, 1.74, 13], iron);
    for (let j = 0; j < 4; j++) {
      f.block([u - 13.5 + j * 9, 406, -125], [5.71, 11.49, 13], marine);
      f.block([u - 13.5 + j * 9, 406, -118.4], [4.23, 8.92, 2.19], steel);
    }
  }
  for (let n = 0; n < 4; n++) {
    const z = -162 - n * 5;
    f.pipe(
      [
        [-637, 402, z],
        [-631, 415, z],
        [-626, 418, z],
        [-531, 418, z],
        [-513, 408, z],
        [-503, 400, z],
      ],
      1.37,
      n % 2 ? steel : orange,
      8,
    );
    for (let j = 0; j < 3; j++) f.drum([-614 + j * 28, 418, z], 1.96, 2.16, iron, 1.96, 8, across);
  }
}

function purifier(f: Frame) {
  f.block([0, 352, 0], [46, 41, 40], concrete);
  f.drum([0, 374, 0], 19, 12, iron, 17, 24);
  f.drum([0, 387, 0], 17, 24, ceramic, 16, 24);
  f.drum([0, 393, 0], 17, 8, marine, 17, 24);
  f.drum([0, 400, 0], 17, 3, steel, 17, 24);
  f.drum([0, 403, 0], 16, 3.42, ivory, 14, 24);
  f.drum([0, 406, 0], 9, 4, iron, 7, 18);
  f.drum([0, 409, 0], 8, 3.21, orange, 8, 18);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    f.block([17 * Math.sin(a), 386, 17 * Math.cos(a)], [1.09, 22.8, 1.6], steel, 0.13, [0, a, 0]);
  }
}
export function shelf(yard: Yard) {
  const f = new Frame(),
    collector = new Frame();
  corridor(f);
  transfer(f);
  service(f);
  purifier(collector);
  for (let k = 0; k < 2; k++) {
    const x = -553 + k * 9,
      z = -245 - k * 55;
    f.pipe(
      [
        [x, 403, z],
        [x, 414, z],
        [x, 418, z + 6],
        [x, 418, -204],
        [x + 11, 418, -189],
        [x + 11, 395, -180],
      ],
      1.63,
      k ? steel : orange,
      8,
    );
    f.block([x, 400, -209], [8.2, 35, 8.7], iron);
    f.block([x, 412, -209], [9.1, 5.2, 9.4], ceramic);
  }
  yard.add(f.finish());
  yard.add(collector.finish(), [model(-546, 0, -245), model(-547, 0, -300)]);
}
