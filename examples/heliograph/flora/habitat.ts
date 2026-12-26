export type HeightAt = (x: number, z: number) => number;
export type AllowsPlant = (x: number, z: number, r: number) => boolean;
export type Kind = "palm" | "acacia" | "juniper" | "grass" | "agave" | "reed" | "brush";
export interface Plant {
  kind: Kind;
  id: number;
  x: number;
  y: number;
  z: number;
  size: number;
  radius: number;
  yaw: number;
  tint: number;
  moisture: number;
}

export const tau = Math.PI * 2;
export function ramp(v: number, lo: number, hi: number) {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

function mix(n: number) {
  let a = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  a = Math.imul(a ^ (a >>> 15), 0x735a2d97);
  return (a ^ (a >>> 15)) >>> 0;
}
export function random(seed: number) {
  let state = seed | 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    return mix(state) / 4294967296;
  };
}
function hash(i: number, j: number) {
  return mix(Math.imul(i, 179877) ^ Math.imul(j, 350813)) / 4294967296;
}
function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    a = ramp(x - i, 0, 1),
    b = ramp(z - j, 0, 1);
  return (
    (1 - b) * (hash(i, j) * (1 - a) + hash(i + 1, j) * a) +
    b * (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a)
  );
}

function grove(x: number, z: number, u: number, v: number) {
  return 1 - ramp((x * x) / (u * u) + (z * z) / (v * v), 0.11, 1);
}
function habitat(heightAt: HeightAt, x: number, y: number, z: number) {
  const step = 86;
  const basin =
    (heightAt(x - step, z) +
      heightAt(x + step, z) +
      heightAt(x, z - step) +
      heightAt(x, z + step)) *
      0.25 -
    y;
  const hollow = ramp(basin, 2, 26);
  const patch = noise((x + 0.27 * z) * 0.0047, (z - 0.36 * x) * 0.008);
  const belt = noise(x * 0.00193, z * 0.00193);
  const dune = ramp(z, 8100, 12340) * ramp(x, 6800, 10740);
  const saline = ramp(x, -1650, 170) * ramp(y, 18, 1);
  const fan = grove(x - 2680, z - 7360, 614, 287);
  const reeds = grove(x + 1210, z - 4592, 536, 241);
  const groveEast = grove(x - 1168, z - 9616, 405, 577);
  const water = Math.max(reeds, 0.94 * fan, (1 - saline) * ramp(y, 57, 1) * ramp(z, 3640, 4400));
  const fringe = grove(x - 4700 + 0.64 * (z - 8580), z - 8580, 584, 446);
  const terrace = grove(x + 2190 - 0.41 * (z - 1830), z - 1830, 392, 729);
  const soil = ramp(0.42 * belt + 0.58 * patch, 0.37, 0.812);
  const damp = Math.max(
    water,
    0.93 * groveEast,
    soil * hollow * 0.76,
    0.74 * fringe,
    0.67 * terrace,
  );
  const density =
    (0.158 + 0.652 * soil + 0.78 * damp + 0.32 * hollow) *
    (1 - dune * 0.976) *
    (1 - 0.965 * saline * (1 - damp)) *
    ramp(y, 2160, 1630);
  return { density, water, damp, dune };
}

const sizes: Record<Kind, readonly [number, number, number]> = {
  palm: [9, 12, 0.8],
  juniper: [3.6, 7.2, 1.45],
  acacia: [4.2, 7.6, 1.84],
  brush: [0.51, 1.74, 1.31],
  grass: [0.34, 0.96, 1.42],
  agave: [0.64, 1.38, 1.25],
  reed: [0.83, 1.84, 1.23],
};
type Habitat = ReturnType<typeof habitat>;
function species(tall: boolean, y: number, soil: Habitat, r: number): Kind {
  if (tall) {
    if (y < 130 && soil.water > 0.31 && r < 0.44 + 0.42 * soil.water) return "palm";
    if (y > 725 || r < ramp(y, 560, 841)) return "juniper";
    return "acacia";
  }
  if (r < 0.7 * soil.water && y < 120) return "reed";
  if (r > 0.86 - 0.12 * ramp(y, 312, 932) && soil.dune < 0.58) return "agave";
  if (r > 0.47 || soil.dune > 0.72) return "brush";
  return "grass";
}

function scatter(
  out: Plant[],
  heightAt: HeightAt,
  allows: AllowsPlant,
  x: number,
  z: number,
  id: number,
  tall: boolean,
) {
  const y = heightAt(x, z);
  if (y < 0.29 || y > 2160) return;
  const soil = habitat(heightAt, x, y, z);
  const rng = random(mix(id));
  const probability = tall
    ? (0.084 + soil.damp * 0.326 + soil.water * 0.218) * soil.density
    : soil.density;
  if (rng() >= probability || (tall && soil.dune > 0.68)) return;
  const n = tall
    ? Math.ceil(2 + 12 * soil.damp + 8 * soil.water)
    : Math.ceil(2 + 3.62 * soil.density);
  const radius = tall ? 54 : 9.2,
    angle = rng() * tau,
    u = Math.cos(angle),
    v = Math.sin(angle);
  const strain = rng();
  for (let k = 0; k < n; k++) {
    const columns = Math.ceil(Math.sqrt(n * 1.8));
    const a = tall
      ? (((k % columns) + rng() * 0.76) / columns - 0.5) * radius * 2
      : (rng() - 0.5) * radius * 2;
    const b = tall
      ? ((Math.floor(k / columns) + rng() * 0.99) / Math.ceil(n / columns) - 0.5) * radius
      : (rng() - 0.5) * radius;
    const px = x + a * u - b * v,
      pz = z + b * u + a * v;
    if (Math.abs(px) > 16000 || Math.abs(pz) > 16000) continue;
    const h = heightAt(px, pz);
    if (h < 0.41 || h > 2130) continue;
    const slope =
      Math.hypot(
        heightAt(px + 5, pz) - heightAt(px - 5, pz),
        heightAt(px, pz + 5) - heightAt(px, pz - 5),
      ) * 0.1;
    if (slope > (tall ? 0.85 : 0.91) + 0.48 * soil.water) continue;
    let kind = species(tall, h, soil, rng() * 0.69 + strain * 0.31);
    if (kind === "palm" && slope > 0.47) kind = "acacia";
    const [min, span, crown] = sizes[kind];
    const size = min + span * (0.13 * strain + 0.87 * rng() ** 1.49),
      r = crown * size;
    const tint = rng(),
      yaw = rng() * tau;
    if (!allows(px, pz, r)) continue;
    out.push({
      kind,
      id: id + k,
      x: px,
      y: h,
      z: pz,
      radius: r,
      size,
      yaw,
      tint,
      moisture: soil.damp,
    });
  }
}

// Narrow ledges beside the canyon fall between the larger woodland plots.
// Jitter one smaller grid per candidate tile and follow shallow terraces.
function wash(
  out: Plant[],
  heightAt: HeightAt,
  allows: AllowsPlant,
  x: number,
  z: number,
  key: number,
) {
  if (x >= -1900 || z < 3620 || z > 12140) return;
  const rng = random(mix(key));
  for (let j = 0; j < 13; j++)
    for (let i = 0; i < 13; i++) {
      const px = x + ((i + rng() * 0.97) * 192) / 13;
      const pz = z + ((j + rng() * 0.97) * 192) / 13;
      if (Math.abs(px) > 16000) continue;
      const h = heightAt(px, pz);
      if (h < 1.4 || h > 83) continue;
      const slope =
        Math.hypot(
          heightAt(px + 4, pz) - heightAt(px - 4, pz),
          heightAt(px, pz + 4) - heightAt(px, pz - 4),
        ) * 0.125;
      const moisture = ramp(h, 83, 4) * ramp(slope, 1.38, 0.74);
      if (rng() > 0.85 * moisture) continue;
      const size = 4.6 + 6.52 * rng(),
        r = size * sizes.acacia[2];
      const tint = 0.22 + rng() * 0.66,
        yaw = rng() * tau;
      if (allows(px, pz, r))
        out.push({
          kind: "acacia",
          x: px,
          y: h,
          z: pz,
          size,
          radius: r,
          yaw,
          tint,
          moisture,
          id: key + 768 + j * 13 + i,
        });
    }
}

export const widths = [192, 48] as const;
export function plots(heightAt: HeightAt, allows: AllowsPlant, layer: 0 | 1, i: number, j: number) {
  const width = widths[layer];
  const plants: Plant[] = [];
  if (Math.abs((i + 0.5) * width) > 16000 + width || Math.abs((j + 0.5) * width) > 16000 + width)
    return plants;
  const key = (((i + 512) * 1024 + j + 512) * 2 + layer) * 1024;
  const n = layer === 0 ? 12 : 14;
  const rng = random(mix(key));
  for (let k = 0; k < n; k++) {
    const x = (i + rng()) * width,
      z = (j + rng()) * width;
    scatter(plants, heightAt, allows, x, z, key + k * 64, layer === 0);
  }
  if (layer === 0) wash(plants, heightAt, allows, i * width, j * width, key);
  return plants;
}
