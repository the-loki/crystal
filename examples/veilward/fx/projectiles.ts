import { cross, energy, ice, lateral, plus, sun, tau, unit } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";
import type { CombatProjectile } from "./types.ts";

export function comet(mesh: GlowMesh, shot: CombatProjectile, time: number) {
  const { position: p, velocity, stage } = shot;
  const r = Math.max(0.044, shot.radius ?? 0.115);
  const dir = unit(velocity),
    side = lateral(dir),
    up = cross(dir, side);
  const speed = Math.hypot(...velocity);
  const tail = plus(p, dir, -Math.min(1.73, speed * 0.109));
  const color = energy(stage);
  mesh.stroke(p, tail, r * 1.61, color, 1.21, 0, r * 0.29);
  for (let i = 0; i < 3; i++) {
    const a = time * 12 + (i * tau) / 3;
    const at = plus(plus(p, side, Math.cos(a) * r), up, Math.sin(a) * r);
    mesh.stroke(at, tail, r * 0.27, color, 1.23, 0.06, r * 0.077);
  }
  mesh.sprite(p, r * 2.71, color, 1.52);
  mesh.sprite(p, r * 1.08, stage === 2 ? ice : sun, 3.26);
}
