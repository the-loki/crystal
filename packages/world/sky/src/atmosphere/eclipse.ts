import type { Vec3 } from "@crystal/renderer";

export interface EclipseTransit {
  progress: number;
  inclination?: number;
}

// Sweep a great circle through the Sun. Choose a stable tangent at either pole.
export function transit(data: Float32Array, progress: number, inclination: number): Vec3 {
  const [x, y, z] = data;
  const length = Math.hypot(x, z);
  const eastX = length > 1e-7 ? -z / length : 1;
  const eastZ = length > 1e-7 ? x / length : 0;
  const distance = (2 * progress - 1) * (data[23] + data[27]);
  const forward = Math.cos(distance);
  const across = Math.sin(distance) * Math.cos(inclination);
  const up = Math.sin(distance) * Math.sin(inclination);
  return [
    forward * x + across * eastX - up * eastZ * y,
    forward * y + up * (eastZ * x - eastX * z),
    forward * z + across * eastZ + up * eastX * y,
  ];
}

function cap(cosine: number) {
  const c = Math.min(1, Math.max(-1, cosine));
  return Math.acos(c) - c * Math.sqrt(1 - c * c);
}

// Integrate the two circular segments in apparent angular coordinates.
export function obscuration(data: Float32Array) {
  const [x, y, z, , u, v, w] = data;
  const d = Math.atan2(
    Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u),
    x * u + y * v + z * w,
  );
  const sun = data[23],
    moon = data[27];
  if (d >= sun + moon) return 0;
  if (d <= Math.abs(sun - moon)) return Math.min(1, (moon / sun) ** 2);
  const solar = cap((d * d + sun * sun - moon * moon) / (2 * d * sun));
  const lunar = cap((d * d + moon * moon - sun * sun) / (2 * d * moon));
  return Math.min(1, Math.max(0, (solar + lunar * (moon / sun) ** 2) / Math.PI));
}
