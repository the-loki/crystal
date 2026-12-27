import { multiply, surface, transform, type Vec3 } from "@crystal/geometry";
import { type Frame, ore, world, type Yard, yaw, zero } from "./yard.ts";

// Both ends are tied to existing canopy masts. Place one eye on each straight
// cable segment, leaving a gap where a pennant has been lost to the wind.
const lines = [
  [669, 676, 10],
  [713, 676, 17],
  [743, 738, 10],
  [779, 764, 12],
  [843, 859, 11],
];
const dyes: readonly Vec3[] = [
  [0.8, 0.115, 0.049],
  [0.92, 0.587, 0.153],
  [0.043, 0.397, 0.387],
  [0.801, 0.677, 0.47],
  [0.138, 0.21, 0.43],
];

function pennant() {
  return surface(
    4,
    4,
    (u, v) => {
      const curl = Math.sin(5.83 * u + 4.27 * v);
      const notch = Math.max(0, 1 - 2 * Math.abs(u - 0.5));
      return [
        (u - 0.5) * (1.341 - 0.289 * v) + v * v * 0.081,
        -v * (1.438 - 0.431 * notch * v),
        v * (0.174 * curl + 0.23 * v),
      ];
    },
    [1, 1, 1, 0.1],
  );
}

export function flags(yard: Yard, f: Frame) {
  const knots: Float32Array[] = [];
  for (const [start, end, n] of lines) {
    const points = Array.from({ length: n + 1 }, (_, i): Vec3 => {
      const t = i / n;
      return [start + (end - start) * t, 262.25 - 7.13 * t * (1 - t), -185.71 + 21.45 * t];
    });
    f.pipe(points, 0.049, ore, 4);
    for (let i = 1; i < n - 1; i++) {
      if ((i + start) % 8 === 2) continue;
      const [x, y, z] = points[i],
        [a, b, c] = points[i + 1];
      const slope = Math.atan2(b - y, Math.hypot(a - x, c - z));
      const heading = yaw - Math.atan2(c - z, a - x);
      const p = world((a + x) / 2, (b + y) / 2, (c + z) / 2);
      const local = transform(zero, [0, 0, slope], 0.906 + 0.176 * Math.sin(x * 2.91));
      knots.push(multiply(transform(p, [0, heading, 0]), local));
    }
  }
  const row = yard.add(
    pennant(),
    knots.map((m) => m.slice()),
    2116,
  );
  row.castShadow = false;
  for (const [i, item] of row.instances.entries())
    item.tint = dyes[(3 * i + Math.floor(i / 7)) % dyes.length];
  let last = -Infinity,
    speed = 0;
  yard.animate((time, _active, _craft, _darkness, wind) => {
    if (wind === speed && (time === last || !wind)) return;
    speed = wind;
    last = time;
    const strength = Math.sqrt(wind / 0.34);
    for (let i = 0; i < knots.length; i++) {
      const m = row.instances[i].model,
        b = knots[i];
      const wave =
        0.31 +
        0.261 * Math.sin(2.3 * time - 0.16 * b[12]) +
        0.138 * Math.sin(4.28 * time + i * 1.147);
      const c = Math.cos(wave * strength),
        s = Math.sin(wave * strength);
      // Hinge on the cable, retaining the rest transform for replay seeks.
      for (let j = 0; j < 3; j++) {
        m[j + 4] = c * b[j + 4] + s * b[j + 8];
        m[j + 8] = c * b[j + 8] - s * b[j + 4];
      }
    }
    row.revision++;
  });
}
