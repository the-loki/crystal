import type { Sheet } from "./sheet.ts";

export function smooth(value: number) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}
function random(seed: number) {
  let n = Math.imul(seed ^ (seed >>> 16), 2246822519);
  n = Math.imul(n ^ (n >>> 13), 3266489917);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function stone(x: number, z: number) {
  return (
    (Math.abs(x) < 6.09 && z >= -32 && z <= 39) ||
    x * x + z * z < 256 ||
    x * x + (z - 54) ** 2 < 400
  );
}
function streak(
  sheet: Sheet,
  x: number,
  y: number,
  z: number,
  scale: number,
  seed: number,
  wind: number,
  bend: number,
) {
  const a = x - sheet.eye[0],
    b = y - sheet.eye[1],
    c = z - sheet.eye[2];
  const d2 = a * a + b * b + c * c;
  if (d2 < 1.763 || d2 > 625) return;
  const depth = a * sheet.vx + b * sheet.vy + c * sheet.vz;
  if (depth <= 0 || depth * depth < d2 * 0.167) return;
  const d = Math.sqrt(d2);
  const opacity =
    scale * (0.188 + 0.683 * seed) * smooth((d - 1.31) * 0.511) * smooth((25 - d) * 0.127);
  if (opacity < 0.009) return;
  const w = 0.00263 + d * 0.001034;
  const h = 0.081 + seed * 0.12 + d * 0.0046;
  sheet.quad(1, x, y, z, sheet.rx * w, 0, sheet.rz * w, -wind * h, h, -bend * h, opacity, 0, seed);
  sheet.stats.streaks++;
}

function splash(
  sheet: Sheet,
  x: number,
  y: number,
  z: number,
  phase: number,
  strength: number,
  seed: number,
) {
  const angle = seed * 31.4;
  const elevation = phase * (1 - phase) * (0.341 + 0.33 * seed);
  const r = phase * 0.096;
  const u = Math.sin(angle) * r,
    v = Math.cos(angle) * r;
  const w = 0.0042 + seed * 0.0041,
    l = 0.012 + 0.026 * Math.abs(phase - 0.5);
  const bright = strength * (1 - phase) * 0.89;
  sheet.quad(
    4,
    x + u,
    y + elevation,
    z + v,
    sheet.rx * w,
    0,
    sheet.rz * w,
    u * 0.17,
    l,
    v * 0.17,
    bright,
    phase,
    seed,
  );
  sheet.quad(
    4,
    x - u,
    y + elevation * 0.784,
    z - v,
    sheet.rx * w,
    0,
    sheet.rz * w,
    -u * 0.16,
    l,
    -v * 0.16,
    bright * 0.69,
    phase,
    seed,
  );
  sheet.stats.splashes += 2;
}

function contact(
  sheet: Sheet,
  x: number,
  y: number,
  z: number,
  age: number,
  gain: number,
  seed: number,
) {
  const water = y < 0,
    life = water ? 0.769 : 0.439;
  if (age > life) return;
  const a = x - sheet.eye[0],
    b = y - sheet.eye[1],
    c = z - sheet.eye[2];
  const d2 = a * a + b * b + c * c;
  if (d2 > 318 || b >= -0.1) return;
  const depth = a * sheet.vx + b * sheet.vy + c * sheet.vz;
  if (depth <= 0 || depth * depth < d2 * 0.197) return;
  const strength = smooth((318 - d2) / 184) * gain * (0.63 + seed * 0.42);
  if (strength < 0.023) return;
  const phase = age / life;
  const r = (0.032 + 0.132 * phase) * (water ? 1.85 : 1 + 0.381 * seed);
  const h = y + (water ? 0.057 : 0.021) + seed * 0.006;
  sheet.quad(water ? 3 : 2, x, h, z, r, 0, 0, 0, 0, -r, strength, phase, seed);
  sheet.stats.ripples++;
  if (age < 0.172) splash(sheet, x, h, z, age / 0.172, strength, seed);
  if (seed > 0.758) {
    const size = 0.141 + phase * 0.567;
    const width = size * (water ? 1.87 : 1);
    sheet.quad(
      5,
      x + age * 0.463,
      h + size * 0.219,
      z + 0.13 * age,
      sheet.rx * width,
      0,
      sheet.rz * width,
      0,
      size * 0.323,
      0,
      strength,
      phase,
      seed,
    );
    sheet.stats.mist++;
  }
}
export function showers(sheet: Sheet, time: number, amount: number) {
  const [x, y, z] = sheet.eye;
  const centerX = Math.floor((x + sheet.vx * 3) / 5),
    centerZ = Math.floor((z + sheet.vz * 3) / 5);
  const gust = 0.162 + 0.038 * Math.sin(time * 0.77) + 0.032 * Math.sin(time * 1.13);
  const strength = 0.52 + 0.48 * amount;
  const n = Math.ceil(amount * 37);
  for (let dz = -5; dz <= 5; dz++)
    for (let dx = -5; dx <= 5; dx++) {
      const j = centerZ + dz,
        i = centerX + dx;
      const seed = Math.imul(i, 393241) ^ Math.imul(j, 137987);
      for (let k = 0; k < n; k++) {
        const key = seed + Math.imul(k + 1, 21121913);
        const s = random(key);
        const px = (i + random(key + 263)) * 5,
          pz = (j + random(key + 601)) * 5;
        const over = stone(px, pz),
          floor = over ? 0 : -21;
        const period = 0.731 + s * 0.348;
        const t = time / period + random(key + 83);
        const age = (t - Math.floor(t)) * period;
        const wind = gust + 0.041 * s;
        const bend = 0.059 + 0.041 * random(key + 3);
        const gain = strength * Math.min(1, amount * 37 - k);
        contact(sheet, px, floor, pz, age, gain, s);
        const base = 16 * (1 - age / period);
        const layer = Math.max(0, Math.round((y - floor - base) / 16));
        const h = base + layer * 16;
        streak(sheet, px - wind * h, floor + h, pz - bend * h, gain, s, wind, bend);
        const adjacent = h + (floor + h < y ? 16 : -16);
        if (adjacent >= 0) {
          streak(
            sheet,
            px - wind * adjacent,
            floor + adjacent,
            pz - bend * adjacent,
            gain,
            s,
            wind,
            bend,
          );
        }
      }
    }
}

export interface Footprint {
  x: number;
  z: number;
  yaw: number;
  time: number;
  force: number;
}

export function wake(sheet: Sheet, mark: Footprint, now: number, amount: number) {
  const { x, z, yaw, time, force } = mark;
  const t = now - time;
  if (t < 0 || t >= 0.63) return;
  const phase = t / 0.63;
  const radius = (0.094 + 0.553 * phase ** 0.63) * force;
  // Less water collects on the open joints of the wooden span.
  const pool = 1 - 0.51 * smooth(z - 15.7) * smooth(33.8 - z);
  sheet.quad(8, x, 0.026, z, radius, 0, 0, 0, 0, -radius, amount * force * pool, phase, x);
  sheet.stats.ripples++;
  const seed = Math.round(time * 60) * 97;
  for (let i = 0; i < 32; i++) {
    const k = seed + i * 7;
    const speed = (0.63 + random(k) * 1.45) * force;
    const vy = (0.51 + 1.13 * random(k + 1)) * force;
    const h = t * (vy - 4.9 * t);
    if (h < 0) continue;
    const azimuth = yaw + Math.PI + (random(k + 2) - 0.5) * 4.93;
    const dx = speed * Math.sin(azimuth),
      dz = speed * Math.cos(azimuth);
    const w = 0.005 + random(k + 3) * 0.008;
    const opacity = amount * (0.61 + random(k + 4)) * smooth(h / 0.06);
    const exposure = 0.008 + 0.014 * random(k + 5);
    sheet.quad(
      4,
      x + dx * t,
      0.031 + h,
      z + dz * t,
      sheet.rx * w,
      0,
      sheet.rz * w,
      dx * exposure,
      (vy - 9.8 * t) * exposure + w,
      dz * exposure,
      opacity,
      phase,
      random(k + 6),
    );
    sheet.stats.splashes++;
  }
}
