import type { SpriteTextures } from "@crystal/2d";
import {
  at,
  blossom,
  cloud,
  deep,
  dot,
  glow,
  gold,
  type Ink,
  illustration,
  ivory,
  jade,
  navy,
  path,
  red,
  scallops,
  star,
  tau,
  teal,
  text,
  wine,
} from "./art.ts";
import { cat } from "./mascot.ts";
import { drums, sides } from "./table.ts";

function disc(c: Ink) {
  dot(c, 0, 0, 276, deep, gold, 5);
  dot(c, 0, 0, 264, wine, gold, 3);
  for (let i = 0; i < 32; i++) {
    c.rotate(tau / 32);
    path(c, "M0 0 L-15 -253 L15 -253Z", red);
  }
  dot(c, 0, 0, 227, red, gold, 4);
  for (let i = 0; i < 48; i++) {
    c.rotate(tau / 48);
    dot(c, 0, -244, 4, ivory);
  }
}

function carp(c: Ink) {
  path(c, "M0 134 Q-48 154 -67 214 Q-10 171 3 168 Q13 204 47 221 Q53 149 0 134", red, navy, 6);
  path(
    c,
    "M-38 -14 Q-117 -11 -85 55 Q-73 38 -42 30 M37 -28 Q68 -1 108 -24 Q92 43 52 26",
    gold,
    navy,
    4,
  );
  path(
    c,
    "M-51 -104 C-42 -208 94 -182 77 -69 Q70 -15 37 52 Q-1 106 18 145 L-11 148 C-60 75 -62 9 -51 -104",
    ivory,
    navy,
    6,
  );
  path(
    c,
    "M-50 -94 Q-36 -202 64 -133 Q40 -130 25 -106 Q9 -75 -50 -94 M-13 4 C-51 -23 4 -86 57 -39 C88 0 16 55 15 88 Q-13 45 -13 4 M-39 67 Q-10 88 7 145 Q-22 140 -39 67",
    red,
  );
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++)
      at(c, -23 + j * 25 + (i % 2) * 9, -45 + i * 22, 0.7, 0, (c) =>
        path(c, "M-15 0 Q0 -15 16 0", "", gold, 3),
      );
  path(
    c,
    "M-41 -83 C-75 -103 -96 -50 -68 -45 M63 -91 Q114 -118 100 -73 M-31 -65 Q17 -30 58 -75",
    "",
    gold,
    5,
  );
  dot(c, -30, -102, 10, navy, gold, 3);
  dot(c, 52, -114, 10, navy, gold, 3);
  dot(c, -32, -107, 3, ivory);
  dot(c, 51, -118, 3, ivory);
}

function wave(c: Ink) {
  path(
    c,
    "M-272 74 C-91 67 -166 -106 -14 -144 C87 -168 147 -76 91 -40 C98 -121 -60 -109 6 -36 C87 37 193 21 272 94 L272 164 H-272Z",
    teal,
    gold,
    5,
  );
  path(
    c,
    "M-203 68 C-90 33 -109 -81 -26 -116 C-157 31 136 18 180 74 M-148 95 C-100 49 -89 -18 -81 -35 Q-87 74 117 103 M-100 119 Q-91 88 -73 59 Q-21 119 42 119",
    "",
    jade,
    12,
  );
  path(
    c,
    "M-124 -63 C-87 -138 -42 -164 23 -151 Q88 -149 116 -104 L85 -111 Q122 -76 88 -37 Q72 -71 68 -42 Q50 -107 -5 -88 Q-36 -92 -11 -111 Q-56 -103 -83 -65 Q-75 -99 -75 -105 Q-107 -76 -124 -63",
    ivory,
  );
  for (let i = 0; i < 9; i++)
    dot(c, 126 - i * 25, -132 - Math.sin(i * 0.52) * 42, 4 + (i % 4) * 2, ivory);
}

function waters(c: Ink) {
  c.save();
  c.beginPath();
  c.rect(0, 0, 1057, 1900);
  c.clip();
  at(c, 535, 1090, 1, 0, disc);
  for (const side of sides) {
    c.save();
    c.translate(535, 0);
    c.scale(side, 1);
    at(c, 306, 1060, 0.94, -0.27, carp);
    at(c, 384, 740, 0.6, 0, cloud);
    at(c, 269, 1379, 1.13, 0.2, wave);
    c.restore();
  }
  at(c, 535, 1060, 0.99, 0, cat);
  at(c, 425, 1390, 0.7, 0.03, wave);
  at(c, 603, 1441, 0.73, -0.12, wave);
  c.fillStyle = deep;
  c.fillRect(0, 1484, 1060, 416);
  at(c, -150, 1470, 1, 0, (c) => scallops(c, 1300, 480, 71, deep, "#16404f"));
  c.restore();
}

function fireworks(c: Ink) {
  for (let i = 0; i < 22; i++) {
    c.rotate(tau / 22);
    const r = i % 2 === 0 ? 72 : 59;
    const color = i % 2 === 0 ? gold : ivory;
    path(c, "M0 20 V51", "", color, 2.9);
    dot(c, 0, r, 3.9, color);
  }
  dot(c, 0, 0, 8, red, gold, 3);
}

function mountain(c: Ink) {
  dot(c, 557, 351, 104, red, gold, 4);
  for (const side of sides) {
    at(c, 535 + side * 204, 303, 0.85, side * 0.2, fireworks);
    at(c, 535 + side * 285, 344, 0.66, 0, cloud);
  }
  path(c, "M265 492 Q412 404 495 290 L575 290 Q686 433 820 492 L697 599 L414 593Z", teal, gold, 6);
  path(c, "M341 480 Q462 409 503 306 L472 397 L501 370 L429 487 L479 472 L426 552Z", jade);
  path(c, "M567 311 L685 466 L642 444 L692 518 L568 472 L610 480Z", navy);
  path(
    c,
    "M421 378 L495 290 H575 L659 383 L601 352 L603 380 L554 346 L531 387 L516 343 L476 371 L481 347Z",
    ivory,
  );
  at(c, 481, 432, 0.82, 0, cloud);
  at(c, 599, 473, 0.65, Math.PI, cloud);
  for (let i = 0; i < 7; i++) at(c, 447 + i * 31, 507 + Math.sin(i) * 6, 0.69, 0.18, star);
}

function fan(c: Ink) {
  c.fillStyle = navy;
  c.fillRect(0, 0, 1200, 1900);
  at(c, 535, 661, 1, 0, (c) => {
    for (let i = 0; i < 32; i++) {
      c.rotate(tau / 32);
      path(c, "M0 0 L-40 -1100 L40 -1100 Z", "#17354a");
    }
    dot(c, 0, 0, 461, "", "#b27b44", 4);
    dot(c, 0, 0, 436, "", "#b27b44", 2);
  });
  at(c, 0, 0, 1, 0, (c) => scallops(c, 1200, 190, 63, teal, "#18867d"));
  path(
    c,
    "M45 435 Q144 141 569 172 Q936 166 1054 434 L967 467 Q930 610 755 690 L535 935 L298 656 Q112 612 135 465Z",
    red,
    gold,
    8,
  );
  path(c, "M66 421 Q190 146 569 199 Q936 188 1022 422 L935 449 L536 895 L137 436 Z", navy, gold, 3);
  for (let i = 0; i < 34; i++) {
    const x = 535 + Math.cos(i * 2.651) * 468;
    const y = 346 + ((i * 131) % 638);
    at(c, x, y, 0.5 + (i % 3) * 0.23, 0.12, star);
  }
  mountain(c);
  for (const [x, y] of drums)
    at(c, 600 + x * 100, 950 - y * 100, 1, 0, (c) => {
      dot(c, 0, 0, 151, teal, gold, 5);
      dot(c, 0, 0, 142, deep, jade, 4);
      for (let j = 0; j < 24; j++) {
        c.rotate(tau / 24);
        path(c, "M-6 -129 L0 -139 L6 -129 L0 -120Z", j % 3 ? red : gold);
      }
      glow(c, 0, 0, 135, "#000000");
    });
}

function trims(c: Ink) {
  path(c, "M1057 1900 V333 Q1124 300 1188 285 V1900Z", deep, gold, 4);
  for (let i = 0; i < 15; i++) {
    const y = 1410 - i * 69;
    at(c, 1125, y, 1, 0, (c) => {
      path(c, "M-36 14 L0 -10 L36 14 L36 -1 L0 -25 L-36 -1Z", i % 3 ? teal : gold);
    });
  }
  for (const side of sides) {
    c.save();
    c.translate(535, 0);
    c.scale(side, 1);
    path(c, "M226 1428 L386 1157 L380 1352Z", wine, gold, 13);
    path(c, "M267 1380 L364 1228 L363 1337Z", red, gold, 5);
    path(
      c,
      "M-9 1750 L-9 1820 L-13 1840 L-18 1850 L-22 1860 L-40 1870 L-20 1880 H529 V1520 L288 1652Z",
      navy,
      gold,
      6,
    );
    path(c, "M19 1762 L298 1674 L516 1556 V1857 H19Z", teal, gold, 3);
    path(c, "M55 1785 L300 1705 L493 1594 V1838 H218", "", gold, 2);
    path(c, "M89 1811 L314 1735 L470 1641 V1813 H388", "", jade, 7);
    at(c, 456, 1710, 0.68, 0, cloud);
    at(c, 383, 1762, 1.31, -0.24, (c) => blossom(c, ivory));
    at(c, 317, 1780, 0.61, 0.8, (c) => blossom(c, red));
    at(c, 271, 1804, 0.49, 0.45, blossom);
    c.restore();
  }
  for (const [x, y, s] of [
    [84, 704, 0.78],
    [105, 1006, 1.3],
    [291, 872, 1.1],
    [399, 820, 0.6],
    [716, 845, 0.75],
    [910, 1110, 1.1],
    [791, 943, 1.4],
    [879, 701, 1.16],
  ]) {
    at(c, x, y, s, x * 0.051, (c) => blossom(c, x % 2 ? ivory : "#ff9e8c"));
  }
}

export function enamel(textures: SpriteTextures) {
  return illustration(
    textures,
    "Pinball enamel",
    1200,
    1900,
    (c) => {
      fan(c);
      waters(c);
      trims(c);
      text(c, "BONUS", 535, 1556, 28, gold, "serif", 7);
      text(c, "★", 535, 1597, 34, red);
    },
    1.3,
    true,
  );
}
