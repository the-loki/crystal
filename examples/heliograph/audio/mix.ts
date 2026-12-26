import type { Flight } from "../flight/state.ts";

const clamp = (x: number) => Math.min(1, Math.max(0, x));
export function levels(
  f: Flight,
  ground: number,
  totality: number,
  { rain, sand } = { rain: 0, sand: 0 },
) {
  const air = clamp(f.speed / 310);
  const water = ground <= 0 ? clamp(1 - f.clearance / 58) : 0;
  const altitude = clamp(f.clearance / 1700);
  const hush = 1 - 0.84 * totality;
  const voice = (gain: number, rate: number) => ({ level: gain * hush, rate });
  return {
    turbines: voice(
      0.162 + 0.18 * f.throttle + 0.069 * f.boost,
      0.67 + 0.44 * f.throttle + 0.23 * air + 0.05 * f.boost,
    ),
    fans: voice(
      0.034 + 0.21 * f.hover,
      0.88 + 0.11 * f.hover + 0.18 * Math.min(1, Math.abs(f.climb) / 43),
    ),
    air: voice(
      0.045 + 0.33 * air + 0.061 * altitude + 0.159 * sand,
      0.72 + 0.48 * air + 0.06 * sand,
    ),
    rain: voice(rain * (0.335 + 0.19 * air), 0.92 + 0.28 * air),
    water: voice(0.32 * water * (0.22 + air * 0.78), 0.844 + 0.27 * air),
  };
}
