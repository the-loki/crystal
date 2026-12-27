import type { Vec3 } from "@crystal/geometry";
import { cliffs } from "../cascade/falls.ts";
import { channels } from "../cascade/placement.ts";
import { boatAt } from "../lagoon/patrol.ts";
import { railPoint } from "../rail/line.ts";
import { cars, pitch, run } from "../rail/traffic.ts";
import { world, yaw } from "../relic/placement.ts";
import type { SiteMix } from "./field.ts";

// Interpolate the audible wheelsets along the surveyed line. Picking the
// nearest car each frame would flip stereo sides at every coupling.
export function railway({ ear, bed, cue }: SiteMix) {
  const [x, , z] = ear.position;
  if (z < -7500 || z > -5500 || x < -6500 || x > 300) return;
  const service = run(ear.time);
  const { head, speed } = service;
  const end = head - (cars.length - 1) * pitch;
  let chain = head;
  for (let n = 0; n < 3; n++)
    chain = Math.max(end, Math.min(head, chain + x - railPoint(chain)[0]));
  const position = railPoint(chain);
  const a = railPoint(chain - 0.5),
    b = railPoint(chain + 0.5);
  const velocity: Vec3 = [speed * (b[0] - a[0]), speed * (b[1] - a[1]), speed * (b[2] - a[2])];
  const fraction = Math.abs(speed) / 36;
  bed("axles", position, 395, 0.635 * Math.sqrt(fraction), Math.max(0.31, fraction), velocity);
  for (const [index, kind] of cars.entries()) {
    if (kind !== "power") continue;
    bed(
      "traction",
      railPoint(head - index * pitch),
      545,
      0.22 + 0.252 * fraction,
      0.58 + 0.4 * fraction,
      velocity,
    );
  }
  if (fraction > 0.31) cue("flange", position, 344, 0.257 * fraction, 109, 835, 52);
  const transfer = service.loading + service.unloading;
  if (transfer > 0) bed("winch", position, 320, 0.3 * transfer, 0.733);
  if (fraction < 0.9) cue("vent", position, 244, 0.28, 91, 867);
}

function waterworks({ ear, bed, cue, wind, night }: SiteMix) {
  // The arcade lies on a sheltered terrace high above the industrial basin.
  const [a, b, c] = world(752, 256, -174);
  const dx = ear.position[0] - a,
    dz = ear.position[2] - c;
  const along = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const offset = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
  const edge = Math.hypot(Math.max(0, Math.abs(along) - 237), ear.position[1] - b, offset);
  const open = 1 - 0.91 * Math.max(0, 1 - (edge / 120) ** 2) ** 2;
  bed("sluice", world(48, 14, 73), 1730, 0.55 * open, 0.84);
  bed("spray", world(-98, 34, 120), 747, 0.284 * open, 0.91);
  bed("winch", world(214, 169, 38), 832, 0.29 * open, 0.68);
  cue("clank", world(216, 114, 22), 740, 0.438 * open, 96, 969);
  cue("vent", world(66, 16, 120), 464, 0.35 * open, 110, 871);
  bed("winch", world(1168, 116, 230), 1250, 0.398 * open, 0.87);
  bed("wash", world(1022, 1, 106), 1050, 0.31 * open, 1.07);
  cue("clank", world(1130, 130, 268), 1250, 0.52 * open, 62, 7, 160);
  cue("vent", world(1218, 106, 194), 880, 0.38 * open, 91, 761, 96);
  if (edge > 188) return;
  const u = Math.max(513, Math.min(970, 752 + along));
  bed("arcade", world(u - 7, 255, -184), 142, 0.181 + 0.176 * night, 0.87 + 0.12 * night);
  bed("canopy", world(u + 3, 261, -161), 119, 0.112 + 0.24 * wind, 0.86 + wind * 0.46);
  for (let j = 0; j < 12; j++) {
    const stall = 506 + j * 42;
    cue(
      "crockery",
      world(stall, 256, j % 2 ? -183 : -164),
      112,
      0.386 + 0.16 * night,
      97,
      stall * 47,
      5,
    );
    cue("vent", world(stall + 13, 255, -182), 65, 0.177, 153, stall + 142, 4);
  }
}

export function districts(m: SiteMix) {
  const { ear, bed, cue, wind } = m;
  const [x, , z] = ear.position;
  if (x > -4800 && x < -380 && z > 2900 && z < 6600) waterworks(m);
  bed("gust", [-7789, 528, 6056], 1720, 0.32 + 0.32 * wind, 0.81 + 0.41 * wind);
  bed("winch", [-7840, 501, 5887], 337, 0.286, 0.99);
  cue("clank", [-7830, 490, 5896], 344, 0.16, 89, 391);
  bed("gust", [2195, 515, 8374], 354, 0.165 + 0.23 * wind, 1.18);
  bed("winch", [2032, 523, 8408], 321, 0.177, 1.19);
  cue("vent", [2078, 514, 8441], 217, 0.16, 130, 905);
  bed("gust", [12884, 1966, -1578], 1860, 0.155 + 0.235 * wind, 0.8 + 0.39 * wind);
  bed("gust", [11712, 192, 12548], 1810, 0.2 + 0.304 * wind, 1.17);
  bed("canopy", [11641, 169, 12563], 742, 0.257, 0.78);
  bed("winch", [-8611, 86, -5350], 1164, 0.32, 0.79);
  cue("clank", [-8653, 64, -5390], 836, 0.27, 83, 751, 78);
  bed("winch", [1197, 251, -8359], 1022, 0.19, 0.67);
}

function marsh(m: SiteMix, at: Vec3, radius: number, seed: number) {
  const { bed, cue, wind, night } = m;
  const [x, y, z] = at;
  bed("reeds", at, radius, 0.223 + wind * 0.29, 0.85 + wind * 0.4);
  bed("wash", [x + 29, y - 1, z + 17], radius * 1.49, 0.29, 0.82);
  bed("insects", [x - 21, y + 2, z - 18], radius, 0.28 * night, 1.02);
  cue(
    "coot",
    [x - 19, y + 1, z + 14],
    radius * 1.3,
    0.238 * (1 - 0.79 * night),
    151,
    seed + 606,
    24,
  );
  cue("bird", [x + 15, y + 9, z - 23], radius * 1.8, 0.241 * (1 - night), 87, seed, 45);
  cue("drip", [x - 4, y, z + 7], radius * 0.74, 0.416, 46, seed + 911, 20);
}

export function shore(m: SiteMix) {
  const { ear, bed, cue, wind } = m;
  const [x, , z] = ear.position;
  for (const site of cliffs) {
    const high = site.jets[0].height;
    bed("plunge", [site.x, 8, site.z], 1070, 0.58, high > 200 ? 0.864 : 1.023);
    bed("spray", [site.x + 12, high * 0.31, site.z - 4], 668, 0.416, 1.1);
    cue("drip", [site.x - 20, 4, site.z + 26], 334, 0.24, 39, 291, 80);
  }
  for (const site of channels) {
    bed("wash", [site.x, 10, site.z], 339, 0.329, 0.99);
    cue("drip", [site.x + 17, 12, site.z + 23], 184, 0.345, 43, 470, 13);
  }
  if (x > 3200 && x < 5050 && z > 2350 && z < 4190) {
    const { position } = boatAt(ear.time);
    bed("winch", position, 374, 0.23, 1.33);
    bed("wash", [4120, 1, 3290], 825, 0.324, 0.86 + wind * 0.45);
    bed("wash", [4498, 1, 2806], 335, 0.29, 1.2);
    cue("drip", position, 298, 0.27, 49, 386, 43);
  }
  if (x > 4080 && x < 9590 && z > 9070 && z < 12880) {
    marsh(m, [6024, 70, 11852], 172, 114);
    marsh(m, [5656, 70, 12008], 314, 220);
    marsh(m, [5148, 69, 10792], 448, 350);
    marsh(m, [4995, 69, 11146], 282, 437);
    bed("canopy", [5025, 78, 11213], 335, 0.266 + 0.42 * wind, 0.84);
    bed("wash", [5203, 70, 10749], 437, 0.36, 1.18);
    bed("wash", [7803, 65, 11147], 1283, 0.37, 0.7);
    bed("wash", [8834, 62, 11403], 801, 0.29, 0.86);
    bed("wash", [7648, 69, 10595], 801, 0.29, 0.91);
    cue("bird", [7751, 93, 11196], 815, 0.18 * (1 - m.night), 111, 631, 140);
  }
}
