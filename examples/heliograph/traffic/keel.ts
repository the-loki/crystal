import {
  across,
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
  moored,
  orange,
  petrol,
  sides,
  steel,
  vermilion,
  windowpane,
  yellow,
} from "./routes.ts";

function bridge(f: Frame) {
  f.hull(
    [
      [-123, 146, 0, 24, 15],
      [-117, 155, 0, 41, 23],
      [-101, 166, 0, 54, 26],
      [-95, 166, 0, 57, 27],
      [-84, 169, 0, 60, 31],
      [-74, 164, 0, 58, 33],
      [-62, 154, 0, 60, 31],
      [-37, 157, 0, 58, 17],
    ],
    ivory,
    0.51,
  );
  f.hull(
    [
      [-107, 161, 0, 55, 25],
      [-96, 165, 0, 60, 29],
      [-91, 165, 0, 61, 30],
    ],
    petrol,
    0.49,
  );
  f.hull(
    [
      [-103, 169, 0, 51, 26],
      [-97, 172, 0, 53, 29],
    ],
    vermilion,
    0.47,
  );
  f.hull(
    [
      [-91, 169, 0, 58, 29],
      [-80, 171, 0, 62, 32],
      [-75, 166, 0, 61, 33],
    ],
    glass,
    0.51,
  );
  f.hull(
    [
      [-78, 168, 0, 63, 35],
      [-74, 166, 0, 64, 35],
    ],
    steel,
    0.49,
  );
  f.hull(
    [
      [-121, 148, 0, 35, 19],
      [-112, 158, 0, 50, 24],
    ],
    iron,
  );
  f.block([211, -89, 0], [30, 3, 56], cobalt, 0.81);
  f.block([207, -91, 0], [37, 1.8, 52], iron);
  f.block([229, -87.92, 0], [2.34, 2.38, 33], frost);
  f.block([143, -122, 0], [39, 6.14, 29], orange, 1.27);
  f.block([136, -128, 0], [17.41, 7.21, 15], iron, 2.14);
  f.block([146, -128, 0], [6.61, 5.38, 13.4], coal, 1.32);
  f.block([150, -128, 0], [2.13, 4.18, 8.29], amber, 0.61);
  for (const side of sides) {
    f.beam([167, -64, side * 32], [185, -111, side * 23], 4.41, 4.39, steel);
    f.beam([206, -76, side * 33], [195, -106, side * 21], 4.67, 3.57, orange);
    f.block([151, -84.1, side * 33.14], [58.11, 11.5, 2.18], windowpane);
    for (let j = 0; j < 9; j++) {
      f.block([127 + j * 6.1, -83.8, side * 34.14], [1.1, 12.76, 1.31], iron);
      f.block([127 + j * 6.1, -96, side * 30], [4.16, 2.41, 1.63], j % 3 === 0 ? amber : ceramic);
    }
    f.block([125, -103, side * 28], [28, 19, 8.31], petrol, 1.3);
    f.block([124, -103, side * 32], [23, 12, 3.21], steel, 0.48);
    for (let k = 0; k < 6; k++)
      f.block([116 + k * 3.26, -102, side * 33.76], [1.82, 8.8, 1.63], iron);
    f.drum([182, -101, side * 28], 5.13, 5.76, steel, 5.13, 18, axial);
    f.drum([182, -101, side * 31], 3.97, 1.41, yellow, 3.83, 18, axial);
  }
  for (let j = -3; j <= 3; j++) {
    f.beam([228.3, -91.1, j * 4.5], [234.1, -78, j * 4.9], 1.3, 1.68, iron);
    f.block([226, -96, j * 4.1], [1.73, 1.41, 2.91], j % 2 ? ivory : amber);
  }
}

function keel(f: Frame) {
  f.hull(
    [
      [-94, -26, 0, 138, 29],
      [-85, -28, 0, 156, 36],
      [-63, -31, 0, 169, 37],
      [-44, -40, 0, 186, 24],
    ],
    petrol,
  );
  f.hull(
    [
      [-115, -178, 0, 19, 17],
      [-102, -178, 0, 24, 26],
      [-71, -182, 0, 29, 29],
      [-29, -193, 0, 35, 21],
    ],
    iron,
  );
  f.block([-43, -81, 0], [269, 13, 66], steel, 1.41);
  f.block([-34, -88, 0], [283, 6.54, 72], iron, 1.12);
  for (const side of sides) {
    f.block([-31, -92, side * 35.44], [293, 5.77, 4.83], orange);
    f.block([-31, -87, side * 35.8], [281, 3.8, 3.6], ceramic);
    f.block([-28, -78, side * 36.47], [266, 3.12, 2.91], windowpane);
    f.block([-34, -73, side * 38], [293, 2.74, 4.86], ivory);
    f.block([-42, -56, side * 54], [272, 4.13, 5.14], iron);
    f.block([-35, -97, side * 35], [279, 4.96, 4.37], steel);
    f.block([-181, -87, side * 27], [34, 29, 7.72], petrol, 1.92);
    for (let j = 0; j < 5; j++) {
      f.block([-192 + 5.8 * j, -85, side * 31], [4.09, 26, 3.3], j % 4 ? steel : vermilion);
      f.block([-192 + 5.8 * j, -79, side * 33], [2.4, 10.81, 1.13], iron);
    }
    f.beam([-196, -87, side * 31], [-229, -7, side * 30], 5.41, 6.13, steel);
    f.beam([-157, -90, side * 35], [-219, -30, side * 31], 3.42, 5.67, ceramic);
  }
  f.drum([-207, -78, 0], 16.1, 35, steel, 9, 24, across);
  f.drum([-226, -78, 0], 13.32, 7.11, coal, 12.18, 28, across);
  f.drum([-229, -78, 0], 9.32, 4, orange, 9.32, 24, across);
  f.drum([-231, -78, 0], 8.1, 3.91, iron, 7.21, 24, across);
}

function girder() {
  const f = new Frame();
  for (const k of sides) {
    f.block([0, -82, k * 37.1], [5.97, 32, 4.61], iron);
    f.block([0, -82, k * 39.6], [3.1, 25.72, 1.56], cobalt);
    f.block([0, -91, k * 40.71], [2, 3.4, 0.766], amber);
    f.beam([0, -87, k * 39], [0, -46, k * 65], 4.16, 6.94, ceramic);
    f.beam([0, -64, k * 54], [12, -83, k * 38], 1.97, 2.93, iron);
    f.block([0, -55, k * 57], [8.4, 8.2, 6.73], vermilion, 0.71);
  }
  return f.finish();
}

export function gondola(yard: Landing) {
  const f = new Frame();
  bridge(f);
  keel(f);
  yard.add(f.finish());
  yard.add(
    girder(),
    Array.from({ length: 11 }, (_, i) => moored(-155 + i * 25.4)),
    2001,
    6950,
  );
}
