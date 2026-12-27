import type { Vec3 } from "@crystal/geometry";
import { ramp, world } from "./yard.ts";

export const warm: Vec3 = [1, 0.268, 0.043];
export const ice: Vec3 = [0.075, 0.54, 1];
export const pearl: Vec3 = [1, 0.754, 0.493];

export function fixture(at: Vec3, color: Vec3, radius: number, phase = 0) {
  return {
    light: { type: "point" as const, position: world(...at), color, radius, intensity: 0 },
    phase,
    distance: 0,
  };
}

type Fixture = ReturnType<typeof fixture>;
const maxLights = 24;
export function localLights() {
  const selected: Fixture[] = [],
    lights: Fixture["light"][] = [];
  function clear() {
    lights.length = 0;
    selected.length = 0;
  }
  function collect(fixtures: Fixture[], eye: Vec3) {
    for (const f of fixtures) {
      const p = f.light.position;
      const d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      if (d > 1770) continue;
      f.distance = d;
      selected.push(f);
    }
  }
  function expose(time: number, active: number, darkness: number) {
    selected.sort((a, b) => a.distance - b.distance);
    // Fade the least relevant lamps before another fixture enters the budget.
    const far = selected[maxLights]?.distance ?? 1770;
    const power = 0.015 + 0.041 * active + darkness * (0.681 + 0.27 * active);
    for (let i = 0; i < Math.min(maxLights, selected.length); i++) {
      const { light, distance, phase } = selected[i];
      const envelope = 1 - ramp(distance, far * 0.701, far);
      const pulse = phase ? 0.842 + 0.158 * Math.sin(time * 3 + phase) : 1;
      light.intensity = power * envelope * pulse * 0.173 * light.radius ** 2;
      if (light.intensity > 0) lights.push(light);
    }
  }
  return { clear, collect, expose, read: () => lights };
}
