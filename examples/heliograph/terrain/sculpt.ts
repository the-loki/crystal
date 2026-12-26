import { quarryHeight, quarrySite } from "../quarry/terrain.ts";

type ReadHeight = (x: number, z: number) => number;
type SurveyMaps = { canyon: ReadHeight; mesa: ReadHeight; range: ReadHeight };

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
function fade(a: number, b: number, v: number) {
  const f = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return f * f * (3 - 2 * f);
}
function rand(x: number, z: number) {
  let k = Math.imul(x, 1619) ^ Math.imul(z, 31337);
  k = Math.imul(k ^ (k >>> 15), 0x5bd1e995);
  k = Math.imul(k ^ (k >>> 13), 0x1b873593);
  return ((k ^ (k >>> 14)) >>> 0) / 2147483648 - 1;
}
function noise(x: number, z: number) {
  const a = Math.floor(x),
    b = Math.floor(z);
  const u = fade(0, 1, x - a),
    v = fade(0, 1, z - b);
  return lerp(lerp(rand(a, b), rand(a + 1, b), u), lerp(rand(a, b + 1), rand(a + 1, b + 1), u), v);
}
function hills(x: number, z: number) {
  return (
    noise(x * 0.0012, z * 0.0012) +
    noise(z * 0.0032, x * 0.0032) * 0.32 +
    noise(x * 0.0091, z * 0.0091) * 0.14
  );
}
function wave(x: number) {
  const t = x - Math.floor(x);
  return 1 - Math.abs(t - 0.75) * (t > 0.75 ? 4 : 4 / 3);
}

function dunes(x: number, z: number, m: number) {
  const swell = noise(x * 0.00046, z * 0.00046);
  const drift = 2100 * noise(x * 0.00013, z * 0.000156);
  const u = 0.86 * x + 0.61 * z;
  const v = 0.64 * x - 0.869 * z;
  const ripple = noise(u / 360, v / 770);
  const wake = noise(u * 0.0014, v * 0.0023);
  const crest = wave(
    (u + drift + 362 * swell + 115 * m) / 657 + 0.118 * Math.sin(v * 0.007) + 0.171 * wake,
  );
  const crossing = wave(
    (0.71 * u - 0.38 * v + 98 * m + 225 * wake) / 340 + 0.077 * Math.cos(v * 0.009),
  );
  const small = wave((u + 0.163 * v + 46 * m + 31 * wake) / 126 + crest * 0.715);
  const dune = crest * crest * fade(-0.65, 0.45, wake + 0.28 * m);
  const crestline = lerp(96 * dune, 42 * crossing ** 2, fade(-0.36, 0.47, ripple));
  return 8 + 51 * (swell + 1) + (crestline + 6.5 * small * small) * (0.81 + 0.24 * m);
}

function tongue(x: number, z: number, rx: number, rz: number, tilt = 0) {
  const r = ((x + z * tilt) / rx) ** 2 + (z / rz) ** 2;
  return r < 1 ? (1 - r) ** 2 : 0;
}

function ravine(x: number, z: number, dem: SurveyMaps, mesa: number) {
  const weight = fade(-4700, -1200, z) * fade(5540, 400, x);
  if (!weight) return mesa;
  const river = dem.canyon(2420 + (x + 16400) / 6.3, 5050 + (z + 4400) / 6.4);
  const h = Math.max(-26, (river - 560 - (x + 16000) * 0.00276) * 0.84);
  return lerp(mesa, h, weight);
}

function basin(x: number, z: number, h: number, m: number) {
  const a = (x - 4620 + 0.24 * (z - 2800)) / 4990,
    b = (z - 2800) / 3900;
  const radius = Math.sqrt(a * a + b * b);
  if (radius > 2.45) return h;
  const north = tongue(x - 3920, z + 820, 1680, 2180, -0.42);
  const cliffs = tongue(x - 8930, z - 3900, 4560, 1170, 0.83);
  const tongueWest = tongue(x - 628, z - 1950, 2870, 932, -1.23);
  const lagoon =
    tongue(x - 8190, z - 490, 1930, 3240, 0.575) + tongue(x - 3100, z - 6710, 2450, 2990, -0.7);
  const shelves =
    0.024 * noise(x * 0.014, z * 0.014) + 0.091 * m + 0.19 * noise(x * 0.00059, z * 0.00051);
  const edge = fade(0.36, 0.95, radius);
  const macro = radius + edge * (0.54 * cliffs + 0.58 * north + 0.46 * tongueWest - 0.36 * lagoon);
  const shore = macro + edge * shelves;
  const depth = Math.max(-24, Math.min(16, (shore - 1) * 29) + m * 2.41);
  const a1 = 142 * noise(x * 0.0034, z * 0.0048) + 285 * m;
  const ridges =
    tongue(x - 6840 + a1, z - 2120 + 0.32 * a1, 1090, 726, -0.98) +
    tongue(x - 2450 + 125 * m, z - 3130 + a1, 768, 1350, 0.63);
  const shoal = (29 + 11 * m + 6 * noise(x * 0.012, z * 0.012)) * ridges;
  const relief =
    macro +
    edge *
      (0.19 * noise(x * 0.00059, z * 0.00051) + 0.052 * m + 0.021 * noise(x * 0.0028, z * 0.0032));
  const tideline = lerp(depth + shoal, h, fade(1.1, 1.77, relief));
  const channel = fade(3200, 300, x) * fade(3100, 4350, z) * fade(7090, 6000, z);
  return lerp(tideline, Math.min(h, tideline), channel);
}

function rim(x: number, z: number, dem: SurveyMaps, h: number) {
  const east = fade(7530, 12450, x) * fade(12300, 3800, z);
  const north = fade(-6700, -14500, z);
  const west = fade(-10950, -16840, x) * fade(4300, -2400, z);
  const weight = 1 - (1 - east) * (1 - north) * (1 - west);
  if (!weight) return h;
  const u = (x - 8600) / 6.45,
    v = (z + 2200) / 7.03;
  const alt = dem.range(9070 + 0.66 * u + 0.59 * v, 8080 - 0.61 * u + 0.79 * v);
  const height = Math.max(116, (alt - 334) * 0.88) + 112;
  return lerp(h, height, weight);
}

function facilities(x: number, z: number, h: number) {
  const forward = 8480 - z;
  if (forward > -428 && forward < 1200 && Math.abs(x - 2048) < 680) {
    const apron = fade(84, 364, Math.hypot(x - 2048, forward));
    const fall = 512 - 0.484 * Math.max(0, forward - 112);
    const lane = fade(603, 54, Math.abs(x - 2048 + 0.058 * forward)) * fade(1130, 675, forward);
    return lerp(512, lerp(h, Math.min(fall, h), lane), apron);
  }
  const r2 = (x - quarrySite[0]) ** 2 + (z - quarrySite[2]) ** 2;
  if (r2 < 4550 ** 2) {
    const mix = fade(2860, 4550, Math.sqrt(r2)) ** 0.69;
    const mine = quarryHeight(x, z);
    return mix === 0 ? mine : lerp(mine, h, mix) + mix * (1 - mix) * 162 * hills(x, z);
  }
  const d = Math.sqrt((x - 1200) ** 2 + (z + 8750) ** 2);
  if (d < 2908) return 180;
  const blend = fade(2908, 5000, d);
  const ring = lerp(180, h, blend) + blend * (1 - blend) * 188 * hills(x, z);
  const axis = Math.max(0, -z - 8750);
  const cut = fade(2860, 410, Math.abs(x - 1200 - axis * 0.12)) * fade(1000, 3100, axis);
  return lerp(ring, Math.min(ring, 286 + 0.155 * axis + 78 * hills(x, z)), cut);
}

export function heightFunction(dem: SurveyMaps) {
  return (x: number, z: number) => {
    const m = hills(x, z);
    const bench = dem.mesa(4700 + (x * 0.81 - z * 0.68) / 8, 4380 + (x * 0.6 + z * 0.86) / 7.6);
    const valley = Math.max(19, (bench - 1186) * 0.89 + 41);
    const relief = ravine(x, z, dem, valley);
    const sand = fade(100, 5700, x + 310 * m) * fade(3880, 9870, z + 180 * m);
    const dunesAndValleys = sand ? lerp(relief, dunes(x, z, m), sand) : relief;
    const high = rim(x, z, dem, dunesAndValleys);
    const edge = fade(16200, 27400, Math.max(Math.abs(x), Math.abs(z)));
    const outside =
      900 + noise(x / 6600, z / 6600) * 540 + noise(z / 1414, x / 1414) * 223 + 179 * m;
    return facilities(x, z, lerp(basin(x, z, high, m), outside, edge));
  };
}
