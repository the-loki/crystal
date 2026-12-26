// World metres, the same datum for the terrain baker, haul road and assembly pads.
export const quarrySite = [-8620, 65, -5350] as const;
const [cx, floor, cz] = quarrySite;
const rise = 25,
  width = 144,
  first = 384,
  steps = 12;
const rim = floor + rise * steps;
const turns = 1.375,
  start = -0.49,
  tau = 2 * Math.PI;
const pitch = (width * steps) / turns;

function outline(a: number) {
  return (
    1 +
    0.083 * Math.cos(2 * a + 0.59) +
    0.054 * Math.sin(3 * a - 0.21) +
    0.035 * Math.sin(5 * a + 1.14) +
    0.014 * Math.cos(9 * a - 0.27)
  );
}

export function benchPoint(level: number, a: number) {
  const r = (first + level * width) * outline(a);
  return [cx + r * Math.cos(a), cz + r * Math.sin(a)] as const;
}

export function haulPoint(t: number) {
  return benchPoint(steps * t, start + tau * turns * t);
}

function smooth(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

function terraces(radius: number, x: number, z: number) {
  const level = (radius - first) / width;
  if (level <= 0) return floor;
  if (level >= steps) return rim;
  const bench = Math.floor(level);
  // Keep the shoulders flat. Only the broken faces take the shorter erosion wavelengths.
  const cracks = 0.026 * Math.sin(x * 0.049 + z * 0.026) + 0.016 * Math.cos(x * 0.077 - z * 0.093);
  return floor + rise * (bench + smooth((level - bench - 0.369 + cracks) / 0.262));
}

export function quarryHeight(x: number, z: number) {
  const dx = x - cx,
    dz = z - cz;
  const r2 = dx * dx + dz * dz;
  if (r2 > 2740 * 2740) return rim;
  if (r2 < 240 * 240) return floor;
  const a = Math.atan2(dz, dx);
  const r = Math.sqrt(r2) / outline(a);
  const base = terraces(r, dx, dz);
  // Fold to the nearest revolution so the ramp has no discontinuity at ±π.
  const cycle = (a - start) / tau;
  const turn = cycle + Math.round((r - first) / pitch - cycle);
  const distance = Math.abs(r - first - turn * pitch);
  if (distance >= 73) return base;
  const road = floor + rise * steps * Math.min(1, Math.max(0, turn / turns));
  return road + (base - road) * smooth((distance - 34) / 39);
}
