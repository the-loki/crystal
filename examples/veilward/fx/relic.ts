import type { Vec3 } from "@crystal/geometry";
import type { Light } from "@crystal/lights";
import { ease } from "../seals/gold.ts";
import { dialCenter } from "../temple/clock.ts";
import type { Impact } from "./impact.ts";
import { amber, blend, clamp, energy, hash, jade, plus, sun, tau, up } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";

// Four triangular faces per half give the fragments a changing silhouette as they tumble.
function shard(
  mesh: GlowMesh,
  p: Vec3,
  size: number,
  a: number,
  tilt: number,
  color: Vec3,
  gain: number,
) {
  const axis: Vec3 = [Math.sin(a) * Math.sin(tilt), Math.cos(tilt), Math.cos(a) * Math.sin(tilt)];
  const side: Vec3 = [Math.cos(a), 0, -Math.sin(a)];
  const front: Vec3 = [
    -Math.sin(a) * Math.cos(tilt),
    Math.sin(tilt),
    -Math.cos(a) * Math.cos(tilt),
  ];
  const top = plus(p, axis, size),
    bottom = plus(p, axis, -size * 0.779);
  for (const sign of [1, -1]) {
    const b = plus(p, side, size * 0.392 * sign);
    const c = plus(p, front, size * 0.247);
    const d = plus(p, front, -size * 0.247);
    mesh.quad(9, top, c, b, bottom, color, gain * (sign < 0 ? 1 : 0.49));
    mesh.quad(9, top, d, b, bottom, color, gain * (sign < 0 ? 0.39 : 0.91));
  }
}

export function dissolve(
  mesh: GlowMesh,
  { power, position, seed, stage }: Impact,
  t: number,
  floor: number,
) {
  const count = Math.round(31 * power);
  for (let i = 0; i < count; i++) {
    const k = seed + i * 29;
    const age = clamp((t - hash(k + 1) * 0.41) / (0.87 + hash(k + 2) * 0.861));
    if (age === 0 || age >= 1) continue;
    const a = hash(k + 3) * tau + 0.62 * age;
    const r = (0.193 + 1.23 * hash(k + 4)) * (1.47 - 1.16 * (1 - age) ** 3) * power;
    const lift = power * ((hash(k + 5) - 0.27) * 0.81 + age * (2.85 - 1.61 * age));
    const p: Vec3 = [
      position[0] + Math.sin(a) * r,
      Math.max(floor + 0.079, position[1] + lift),
      position[2] + Math.cos(a) * r,
    ];
    const gain = clamp(8 * age) * clamp((1 - age) * 2.46);
    const color = i % 3 === 0 ? sun : energy(stage);
    if (i % 3 === 1) {
      const size = power * (0.059 + 0.159 * hash(k + 6)) * (1 - 0.61 * age);
      shard(mesh, p, size, a + age * 9, age * 4.22 + hash(k + 8) * tau, color, 1.2 * gain);
    } else {
      mesh.stroke(p, plus(p, up, -0.277 * power), 0.037 * power, color, gain, 0.017, 0.007);
      mesh.sprite(p, 0.077 * power, color, gain);
    }
  }
}

export function beacon(mesh: GlowMesh, { position, seed, power, life }: Impact, t: number) {
  const gain = clamp(t * 3 + 0.22) * clamp((life - t) / 1.39);
  const p = plus(position, up, 0.033);
  const core = plus(p, up, power * (1.68 + 0.111 * Math.sin(t * 2.05)));
  for (let i = 0; i < 11; i++) {
    const k = seed + i * 13;
    const a = (i * tau) / 11 + t * 0.374;
    const radius = (0.19 + 0.51 * hash(k + 1)) * power;
    const b = plus(p, [Math.sin(a), 0, Math.cos(a)], radius);
    const d = plus(b, up, power * (2.15 + hash(k + 3) * 2.49));
    const color = i % 3 ? sun : amber;
    mesh.stroke(b, d, radius * 0.32, color, 0.37 * gain, 0.021 * gain, 0.033);
  }
  mesh.stroke(
    p,
    plus(core, up, 2.25 * power),
    0.219 * power,
    sun,
    1.09 * gain,
    0.028 * gain,
    0.062,
  );
  mesh.ring(p, up, 0.917 * power, 0.044, amber, 0.86 * gain, 56);
  mesh.ring(p, up, 0.847 * power, 0.013, sun, 0.69 * gain, 54);
  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3 + t * 1.241;
    const axis: Vec3 = [Math.sin(a) * 0.8, 0.6, Math.cos(a) * 0.8];
    mesh.ring(
      core,
      axis,
      power * (0.441 - 0.044 * j),
      0.014 * power,
      j === 1 ? jade : sun,
      0.85 * gain,
      31,
    );
  }
  shard(mesh, core, power * 0.362, t * 2.41, 0.071, sun, 1.27 * gain);
  mesh.sprite(core, 1.24 * power, sun, 0.67 * gain);
  mesh.sprite(core, 0.864 * power, sun, 0.93 * gain, 2, 0.37 * power);
  for (let i = 0; i < 51; i++) {
    const u = (hash(seed + i * 17 + 1) + t * 0.42) % 1;
    const radius = (0.23 + hash(seed + i * 7 + 3) * 0.83) * power;
    const a = i * 2.397 + u * 1.629;
    const dot = plus(p, [radius * Math.cos(a), u * 3.42 * power, radius * Math.sin(a)]);
    mesh.sprite(
      dot,
      0.034 + 0.047 * hash(seed + i + 1),
      i % 3 ? sun : jade,
      1.118 * gain * Math.sin(u * Math.PI),
    );
  }
}

// The current reverses on the final blow. A traveling highlight lights the
// altar and follows each strand while its tail uncoils from the relic.
export function restoreDial(
  mesh: GlowMesh,
  { position, seed }: Impact,
  t: number,
  lights: Light[],
) {
  if (t <= 0.154 || t >= 1.62) return;
  const envelope = clamp((t - 0.154) * 5.71) * clamp((1.62 - t) * 2.08);
  const source = plus(position, up, 1.63);
  lights.push({
    type: "point",
    position: source,
    radius: 8.91,
    color: sun,
    intensity: 87 * envelope,
  });
  for (const side of [-1, 1]) {
    const crest = ease(0.154, 1.18, t);
    const color = side < 0 ? sun : jade;
    const path = (f: number): Vec3 => {
      const [x, y, z] = blend(source, dialCenter, f);
      const arch = Math.sin(f * Math.PI);
      const orbit = f * 5.43 - t * 2.65;
      return [
        x + side * (f * 3.72 + arch * (3.033 + Math.sin(orbit) * 1.363)),
        y - f * 6.88 + arch * (side * 1.05 * Math.cos(orbit) - 0.24),
        z - f * 3.38 + arch * 1.94 * Math.cos(orbit + side),
      ];
    };
    const focus = path(crest);
    lights.push({ type: "point", position: focus, radius: 8.09, color, intensity: 74 * envelope });
    mesh.sprite(focus, 1.48, color, 0.74 * envelope);
    mesh.sprite(focus, 1.74, sun, envelope * 2.1, 2, 0.834);
    let last = source;
    for (let i = 1; i <= 36; i++) {
      const f = (crest * i) / 36;
      const next = path(f);
      const pulse = clamp(1 - Math.abs(f - crest) * 7.25);
      const width = 0.046 + 0.119 * pulse;
      const strength = (0.674 + pulse) * envelope;
      mesh.stroke(last, next, width * 3.7, color, strength * 0.44);
      mesh.stroke(last, next, width, blend(color, sun, pulse), strength * 1.42);
      last = next;
    }
    for (let i = 0; i < 53; i++) {
      const k = seed + i * 16;
      const f = (hash(k) + t * (0.661 + 0.53 * hash(k + 1))) % 1;
      if (f >= crest) continue;
      const p = path(f);
      const offset = plus(p, [hash(k + 2) - 0.5, hash(k + 3) - 0.5, hash(k + 4) - 0.5], 2.95);
      const gain = envelope * clamp((crest - f) * 11) * clamp(f * 11);
      mesh.stroke(offset, plus(offset, up, -0.21), 0.033, color, gain, 0.017, 0.011);
      mesh.sprite(offset, 0.048 + 0.086 * hash(k + 5), sun, 1.283 * gain);
    }
  }
}
