import type { Vec3 } from "@crystal/renderer";
import { Build, iron, ivory, type Level, shade, stone, tag, terra, white, wood } from "./build.ts";
import { theatre } from "./cinema.ts";
import { awning, lantern, parasol, planter, railing, shops, upper, windowBay } from "./facade.ts";
import { landmark } from "./landmark.ts";
import { homes, type Kind } from "./plan.ts";
import { rivieraHotel } from "./riviera-hotel.ts";

const sea: Vec3 = [0.032, 0.169, 0.161];
const sage: Vec3 = [0.127, 0.221, 0.116];
const blue: Vec3 = [0.037, 0.133, 0.269];
const wine: Vec3 = [0.414, 0.048, 0.037];
const finishes: Record<(typeof homes)[number], [Vec3, Vec3, Vec3, number]> = {
  casa: [[0.879, 0.752, 0.541], sea, wine, 3],
  lemon: [[0.898, 0.541, 0.145], sage, sea, 3],
  coral: [[0.823, 0.324, 0.184], sea, wine, 4],
  sea: [[0.384, 0.623, 0.645], blue, blue, 3],
  ochre: [[0.641, 0.308, 0.102], sage, sea, 4],
  loggia: [[0.907, 0.814, 0.612], blue, blue, 4],
  hotel: [[0.938, 0.83, 0.651], sea, wine, 5],
  villa: [[0.853, 0.599, 0.274], wine, wine, 2],
  rosa: [[0.734, 0.319, 0.281], blue, sea, 4],
};

export function gable(
  b: Build,
  w: number,
  d: number,
  y: number,
  rise: number,
  hue: Vec3,
  wall: Vec3,
) {
  const r = w * 0.5,
    front = d * 0.5 + 0.282;
  const peak = y + rise;
  for (const side of [-1, 1]) {
    const x = r * side;
    b.quad(
      [x, y, -d * 0.5 * side],
      [x, y, d * 0.5 * side],
      [x, peak, -0.01 * side],
      [x, peak, 0.01 * side],
      wall,
      tag.plaster,
    );
    const l = (-r - 0.276) * side,
      h = -l;
    b.quad([l, y, front * side], [h, y, front * side], [l, peak, 0], [h, peak, 0], hue, tag.roof);
    if (b.far) continue;
    b.block(0, y - 0.071, front * side, w + 0.54, 0.147, 0.138, shade(hue, 0.82), tag.roof);
    for (const sign of [-1, 1]) {
      const u = sign * (r + 0.243);
      b.beam([u, y, front * side], [u, peak, 0], 0.169, ivory, tag.marble);
    }
  }
  if (!b.far) b.block(0, peak + 0.04, 0, w + 0.69, 0.17, 0.186, shade(hue, 1.22), tag.roof);
}

function chimney(b: Build, x: number, y: number, z: number, wall: Vec3) {
  b.block(x, y + 0.482, z, 0.592, 1.08, 0.649, wall, tag.plaster);
  b.block(x, y + 1.046, z, 0.721, 0.086, 0.776, white, tag.marble);
  b.block(x, y + 1.202, z, 0.488, 0.22, 0.52, iron, tag.iron);
  b.block(x, y + 1.343, z, 0.723, 0.107, 0.784, terra, tag.roof);
  if (!b.near) return;
  const pole = x - 0.671;
  b.block(pole, y + 0.781, z, 0.04, 2.612, 0.04, iron, tag.iron);
  b.block(pole, y + 1.98, z, 1.27, 0.028, 0.028, iron, tag.iron);
  for (let i = 0; i < 5; i++)
    b.block(pole - 0.56 + i * 0.268, y + 1.983, z, 0.029, 0.029, 0.563, iron, tag.iron);
}

function pergola(b: Build, y: number) {
  const tint = shade(wood, 1.71);
  for (const x of [-3.89, 0.16]) {
    for (const z of [0.546, 3.984]) b.block(x, y + 1.661, z, 0.144, 2.832, 0.153, tint, tag.wood);
    b.block(x, y + 3.04, 2.209, 0.187, 0.208, 4.233, tint, tag.wood);
  }
  for (let i = 0; i < 7; i++) {
    const z = 0.349 + i * 0.633;
    b.block(-1.87, y + 3.172, z, 4.851, 0.17, 0.154, tint, tag.wood);
    if (i === 6) break;
    const height = y + 3.17;
    const panel = (v: number, sign: number): Vec3 => [
      -1.87 + 2.082 * sign,
      height - 0.182 * Math.sin(Math.PI * v),
      z + v * 0.633,
    ];
    for (let j = 0; j < 4; j++) {
      const a = (j + 1) / 4,
        c = j / 4;
      b.quad(panel(a, -1), panel(a, 1), panel(c, -1), panel(c, 1), white, tag.shade);
    }
  }
  b.block(-1.88, y + 0.93, 2.433, 1.79, 0.147, 0.854, white, tag.marble);
  b.block(-1.88, y + 0.59, 2.433, 0.325, 0.71, 0.336, iron, tag.iron);
}
function rooftop(b: Build, y: number, key: number, accent: Vec3) {
  b.block(0, y + 0.146, 0, 10.42, 0.28, 9.344, ivory, tag.marble);
  for (const sign of [-1, 1]) {
    b.block(sign * 4.85, y + 0.644, 0, 0.3, 0.77, 9, white, tag.plaster);
    b.block(0, y + 0.644, sign * 4.34, 9.61, 0.77, 0.31, white, tag.plaster);
  }
  b.block(-1.87, y + 1.466, -1.86, 4.528, 2.55, 4.125, white, tag.plaster);
  b.block(-1.87, y + 2.77, -1.86, 4.789, 0.18, 4.269, ivory, tag.marble);
  if (b.far) return;
  parasol(b, 2.48, 1.8, y + 0.28, accent);
  b.panel(-1.78, y + 1.37, 0.214, 1.39, 2.22, wood, tag.wood);
  b.panel(-1.78, y + 1.76, 0.224, 1.17, 1.24, blue, tag.glass);
  if (key === homes.indexOf("hotel")) pergola(b, y);
  else parasol(b, -2.916, 2.28, y + 0.28, accent, 1.26);
  for (let i = 0; i < 4; i++)
    planter(b, -3.63 + i * 2.41, y + 1.16, 4.33, 1.4, [0.816, 0.016, 0.187]);
}

function trims(b: Build, height: number, storeys: number, key: number) {
  b.block(0, height - 0.067, 0, 10.426, 0.207, 9.392, ivory, tag.marble);
  b.block(0, 3.134, 0, 10.21, 0.162, 9.228, ivory, tag.marble);
  if (b.far) return;
  for (let i = 2; i < storeys; i++)
    b.block(0, i * 3.17 - 0.09, 0, 10.094, 0.092, 9.082, ivory, tag.marble);
  for (const sign of [-1, 1]) {
    b.block(sign * 4.85, height * 0.5, 4.469, 0.37, height, 0.28, ivory, tag.marble);
    b.block(sign * 4.58, height * 0.5, 4.71, 0.074, height, 0.088, iron, tag.iron);
    if (!b.near) continue;
    for (let i = 0; i < Math.floor(height / 0.534); i++) {
      b.block(
        sign * 4.827,
        i * 0.534 + 0.223,
        4.52,
        0.389 + (i % 2) * 0.189,
        0.469,
        0.249,
        shade(white, i % 2 ? 0.94 : 0.87),
        tag.marble,
      );
    }
    for (let i = 0; i < storeys; i++)
      b.block(sign * 4.58, i * 3.17 + 1.94, 4.726, 0.13, 0.081, 0.116, wood, tag.iron);
  }
  if (b.near && key % 2 === 0) {
    b.beam([-4.31, 3.3, 4.54], [-4.31, 3.891, 5.49], 0.058, wood, tag.iron);
    b.panel(-4.304, 3.59, 5.463, 0.544, 0.69, key % 3 ? blue : wine, tag.wood);
  }
}

function residence(b: Build, type: (typeof homes)[number]) {
  const [wall, blinds, accent, storeys] = finishes[type];
  const key = homes.indexOf(type);
  const height = 3.17 * storeys;
  b.block(0, height * 0.5, 0, 10, height, 9, wall, tag.plaster);
  trims(b, height, storeys, key);
  const hotel = type === "hotel" || type === "loggia";
  if (hotel || type === "villa") rooftop(b, height, key, accent);
  else {
    gable(b, 10, 9, height, 1.64 + (key % 2) * 0.42, shade(terra, 0.78 + (key % 5) * 0.115), wall);
    if (!b.far || key % 2) chimney(b, key % 3 ? 3.012 : -3.48, height + 1.42, -1.041, wall);
  }
  b.facing(0, 0, 4.5, () => {
    shops(b, 10, key, accent, key);
    upper(b, storeys, 3, 10, blinds, key, true, hotel);
  });
  for (const side of [-1, 1]) {
    b.facing(side * Math.PI * 0.5, side * 5, 0, () => {
      for (const x of [-2.13, 2.13]) windowBay(b, x, 0, 1.16, false, blinds, key);
      upper(b, storeys, 2, 8.5, blinds, key, false);
    });
  }
  if (!b.far) b.facing(Math.PI, 0, -4.5, () => upper(b, storeys, 3, 10, blinds, key, false));
}

function cafe(b: Build) {
  b.block(0, 1.71, -1.51, 10, 3.48, 5.98, [0.801, 0.646, 0.398], tag.plaster);
  b.facing(0, 0, -1.51, () => gable(b, 10, 5.98, 3.47, 1.11, terra, ivory));
  b.facing(0, 0, 1.48, () => shops(b, 10, 1, blue, 9));
  for (const side of [-1, 1]) {
    b.facing(side * Math.PI * 0.5, side * 5, -1.51, () => {
      for (const x of [-1.37, 1.37]) {
        windowBay(b, x, 0.165, 1.28, false, sea, 3);
        if (b.near) planter(b, x, 0.607, 0.243, 1.37, [0.96, 0.04, 0.171]);
      }
      if (b.far) return;
      b.block(0, 0.187, 0, 6.02, 0.36, 0.219, stone, tag.stone);
      b.block(0, 3.314, 0, 6.22, 0.164, 0.254, ivory, tag.marble);
      awning(b, 0, 3.175, 5.687, 0.69, wine);
      b.panel(0, 3.649, 0.026, 2.89, 0.425, white, tag.sign, 10);
      if (b.near) lantern(b, 0, 2.486);
    });
  }
  b.facing(Math.PI, 0, -4.5, () => {
    for (const x of [-3.28, 0, 3.28]) windowBay(b, x, 0.115, 1.29, false, blue, 5);
  });
}
function seafront(b: Build, bar: boolean) {
  b.block(0, -0.22, 0, 10.25, 0.46, 9.37, ivory, tag.paving);
  if (bar) cafe(b);
  else {
    railing(b, 0, 0, -4.4, 9.927, 1.077);
    b.block(0, 0.52, -3.64, 5, 0.94, 0.978, ivory, tag.stone);
    b.block(0, 1.034, -3.64, 5.11, 0.128, 1.112, wood, tag.wood);
  }
  for (const sign of [-1, 1]) {
    if (!bar) parasol(b, 2.64 * sign, -1.345, 0, blue, 1.688);
    parasol(b, 3.22 * sign, 3.283, 0, bar ? sea : wine, 1.318);
    if (!b.far) planter(b, 4.486 * sign, 0.176, 4.185, 0.927, [0.857, 0.027, 0.207]);
  }
}

export function architecture(type: Kind, level: Level) {
  const b = new Build(level);
  if (type === "cinema") {
    theatre(b);
    return b.finish();
  }
  if (type === "palace") {
    rivieraHotel(b);
    return b.finish();
  }
  const church = type === "church",
    tower = type === "tower";
  const deck = type === "bar" || type === "deck";
  const bottom = deck ? 6.18 : 4.28;
  b.block(0, -bottom * 0.5, 0, 10.039, bottom, 9.067, stone, tag.stone);
  b.block(0, -0.067, 0, 10.39, 0.139, 9.49, ivory, tag.paving);
  if (church || tower) landmark(b, tower);
  else if (deck) seafront(b, type === "bar");
  else residence(b, type);
  return b.finish();
}
