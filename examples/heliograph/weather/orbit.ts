import type { Vec3 } from "@crystal/renderer";
import { sun } from "../atmosphere.ts";

const hourAngle = Math.PI / 12;
const reference = Math.atan2(sun[0], -sun[2]) + 5 * hourAngle;
const tilt = sun[1] / Math.hypot(...sun) / Math.cos(5 * hourAngle);
function ramp(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

export function orbit(hour: number) {
  const angle = (hour - 12) * hourAngle;
  const altitude = tilt * Math.cos(angle);
  const heading = reference - angle;
  const span = Math.sqrt(1 - altitude * altitude);
  const sunDirection: Vec3 =
    hour === 17 ? sun : [span * Math.sin(heading), altitude, -span * Math.cos(heading)];
  const darkness = ramp((0.109 - altitude) / 0.165);
  const blue = ramp((0.017 - altitude) / 0.132);
  const moonDirection: Vec3 = [
    0.15 + 0.59 * Math.sin(angle),
    0.184 + Math.max(0, -altitude) * 0.21,
    -1,
  ];
  const lunar = ramp((0.006 - altitude) / 0.059);
  const night = ramp(-altitude / 0.25);
  return {
    darkness,
    exposure: 1 + darkness * 1.1 + blue * 1.46 - 0.34 * ramp((altitude - 0.25) / 0.62),
    sky: {
      sunDirection,
      moonDirection,
      moonIntensity: 0.36 * lunar,
      upper: night,
      stars: 1.84 * night,
    },
  };
}
