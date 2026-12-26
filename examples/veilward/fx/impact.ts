import type { Vec3 } from "@crystal/geometry";
import { clamp, energy, hash, ice, jade, plus, red, sun, tau, unit, up } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";
import { beacon, dissolve } from "./relic.ts";
import { burst, heal, parry } from "./sigil.ts";
import { rupture } from "./storm.ts";
import type { CombatHit } from "./types.ts";

const duration: Partial<Record<CombatHit["kind"], number>> = {
  slam: 7.3,
  lightning: 7.3,
  death: 2.18,
  victory: 6.68,
  burst: 1.17,
  heal: 1.17,
};

export function eventSample(hit: CombatHit, started: number, n: number) {
  const position: Vec3 = [...hit.position];
  const direction = hit.direction ? unit(hit.direction) : up;
  const power = Math.min(3, Math.max(0.22, hit.power ?? 1));
  const seed =
    (Math.round(started * 60) * 6401 + Math.round(position[0] * 19 + position[2] * 127) + n * 439) |
    0;
  const life = duration[hit.kind] ?? 0.83;
  return { ...hit, position, direction, started, power, seed, life };
}
export type Impact = ReturnType<typeof eventSample>;

function sparks(mesh: GlowMesh, hit: Impact, t: number, floor: number, color: Vec3) {
  const { position: p, seed, power, direction } = hit;
  const count = Math.round((hit.kind === "launch" ? 9 : 29) * power);
  for (let j = 0; j < count; j++) {
    const k = seed + 17 * j;
    const life = 0.147 + 0.48 * hash(k + 1);
    if (t >= life) continue;
    const fragment = j % 5 === 4;
    const angle = tau * hash(k + 2);
    const speed = (1.79 + hash(k + 3) * 5.8) * Math.sqrt(power);
    const v: Vec3 = plus(
      [speed * Math.sin(angle), speed * (hash(k + 4) * 1.56 - 0.36), speed * Math.cos(angle)],
      direction,
      speed * 0.64,
    );
    const gravity = fragment ? 11.6 : 8.83;
    const origin = Math.max(floor, p[1]);
    const touch = (v[1] + Math.sqrt(v[1] ** 2 + 4 * gravity * (origin - floor))) / (2 * gravity);
    function point(time: number): Vec3 {
      const after = Math.max(0, time - touch);
      const u = time - after * 0.62;
      const y =
        after > 0
          ? floor + after * ((2 * gravity * touch - v[1]) * 0.36 - after * gravity)
          : origin + time * (v[1] - gravity * time);
      return [p[0] + v[0] * u, Math.max(floor + 0.009, y), p[2] + v[2] * u];
    }
    const fade = clamp((1 - t / life) * 1.8);
    const head = point(t);
    if (fragment) {
      const radius = (0.017 + hash(k + 7) * 0.048) * power;
      mesh.sprite(head, radius, color, 0.73 * fade, 6, radius * 1.41);
    } else {
      const start = point(Math.max(0, t - 0.018 - 0.032 * hash(k + 5)));
      const width = (0.009 + 0.021 * hash(k + 6)) * Math.sqrt(power);
      const tint = j % 3 ? color : sun;
      mesh.stroke(head, start, width, tint, 1.87 * fade, 0.069 * fade, width * 0.24);
      mesh.sprite(head, width * 1.37, tint, 0.9 * fade);
    }
  }
}
export function impact(mesh: GlowMesh, hit: Impact, time: number, floor: number) {
  const t = Math.max(0, time - hit.started);
  if (t >= hit.life) return;
  const { kind, position, power, direction } = hit;
  if (kind === "burst") return burst(mesh, hit, t);
  if (kind === "heal") return heal(mesh, hit, t);
  if (kind === "parry") {
    parry(mesh, hit, t);
    sparks(mesh, hit, t, floor, ice);
    return;
  }
  if (kind === "death") dissolve(mesh, hit, t, floor);
  if (kind === "victory") beacon(mesh, hit, t);
  const color = kind === "block" ? jade : kind === "hurt" ? red : energy(hit.stage);
  if (kind === "slam" || kind === "lightning") rupture(mesh, hit, t, floor, color);
  const flash = clamp(1 - t / 0.192) ** 1.6;
  if (flash) {
    const r = (0.6 + 0.29 * flash) * power;
    mesh.sprite(position, r, color, 0.95 * flash);
    mesh.sprite(position, r * 1.23, kind === "block" ? ice : sun, 2.9 * flash, 2, r * 0.65);
  }
  if (kind === "block") {
    const f = clamp(t / 0.298);
    mesh.ring(
      position,
      direction,
      (0.169 + 0.54 * (1 - (1 - f) ** 3)) * power,
      0.049 * power,
      ice,
      1.2 * (1 - f),
    );
  }
  if (t < 0.68) sparks(mesh, hit, t, floor, color);
}
