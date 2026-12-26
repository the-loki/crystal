import type { Vec3 } from "@crystal/geometry";
import type { Impact } from "./impact.ts";
import { clamp, cross, hash, ice, jade, lateral, plus, sun, tau, up } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";

function polar(p: Vec3, angle: number, r: number, h: number): Vec3 {
  return [p[0] + r * Math.sin(angle), p[1] + h, p[2] + r * Math.cos(angle)];
}

export function parry(mesh: GlowMesh, hit: Impact, t: number) {
  if (t >= 0.278) return;
  const { position: p, power, direction } = hit;
  const x = lateral(direction),
    y = cross(x, direction);
  const gain = 1 - t / 0.278;
  const r = (1 - gain ** 4) * power;
  mesh.ring(p, direction, 0.34 + 0.644 * r, 0.037 * power, ice, gain, 40);
  mesh.sprite(p, 0.651 * power, jade, 0.68 * gain);
  mesh.sprite(p, 0.91 * power, sun, 2.84 * gain ** 3, 2, 0.349 * power);
  for (const sign of [-1, 1]) {
    const q = 0.52 * power + 0.591 * r;
    const side = plus(p, x, sign * q);
    for (const tilt of [-1, 1]) {
      const tip = plus(side, y, sign * tilt * q * 0.87);
      const color = tilt > 0 ? sun : jade;
      mesh.stroke(p, tip, 0.126 * power, color, 3.81 * gain ** 2, 0.24 * gain, 0.011);
      mesh.sprite(tip, 0.081 * power, color, 0.82 * gain, 2);
    }
  }
}

const lime: Vec3 = [0.364, 1, 0.128];
export function heal(mesh: GlowMesh, hit: Impact, t: number) {
  const { position: p, life, seed } = hit;
  const age = t / life;
  for (let j = 0; j < 28; j++) {
    const k = seed + j * 33;
    const u = age / (1 - 0.234 * hash(k));
    if (u >= 1) continue;
    const glow = clamp(u * 4 + 0.19) * clamp((1 - u) * 3.4);
    const color = j % 3 ? lime : sun;
    const angle = (j * tau) / 28 + hash(k + 3);
    const reach = 0.71 + 0.54 * hash(k + 5);
    const high = hash(k + 2) * 1.59 - 0.99;
    const span = 2.21 + hash(k + 4) * 3.37;
    function point(v: number) {
      return polar(
        p,
        angle + span * v,
        reach * (1 - v),
        high * (1 - v) + 0.394 * Math.sin(v * Math.PI),
      );
    }
    const head = point(u);
    mesh.sprite(head, 0.078 * glow, color, 1.78 * glow, 2, 0.124 * glow);
    mesh.sprite(head, 0.119 * glow, color, 0.362 * glow);
    const count = j % 5 ? 2 : 9;
    let a = head;
    for (let i = 1; i <= count; i++) {
      const b = point(Math.max(0, u - 0.025 * i));
      const tint = (j % 5 ? 0.803 : 0.621) * glow;
      mesh.stroke(a, b, 0.026, color, tint * (1 - (i - 1) / count), tint * (1 - i / count));
      a = b;
    }
  }
}

// UV follows the circumference so the inlaid dial stays sharp from either side.
function seal(mesh: GlowMesh, p: Vec3, r: number, angle: number, gain: number) {
  if (gain <= 0) return;
  const n = 60;
  let a = polar(p, angle, r * 0.646, 0.037),
    b = polar(p, angle, r, 0.037);
  for (let i = 1; i <= n; i++) {
    const theta = angle + (tau * i) / n;
    const c = polar(p, theta, r * 0.646, 0.037),
      d = polar(p, theta, r, 0.037);
    mesh.quad(10, a, b, c, d, jade, gain, gain, (i - 1) / n, i / n);
    a = c;
    b = d;
  }
}

function crescent(mesh: GlowMesh, p: Vec3, angle: number, r: number, lift: number, gain: number) {
  const n = 14;
  let a = polar(p, angle, r, 0.108 + lift * 1.042),
    b = a;
  for (let i = 1; i <= n; i++) {
    const u = i / n,
      theta = angle - u * 0.955;
    const arc = r * (1 - 0.44 * u ** 1.57);
    const h = 0.108 + lift * 1.042 * (1 - u) ** 1.97;
    const c = polar(p, theta, arc, h);
    const d = polar(
      p,
      theta + 0.066 * Math.sin(Math.PI * u),
      arc * (1 - 0.115 * Math.sin(Math.PI * u)),
      0.108 + lift * 1.042 * (1 - u) ** 7.7,
    );
    mesh.quad(11, a, b, c, d, jade, gain, gain, (i - 1) / n, u);
    a = c;
    b = d;
  }
}

export function prime(mesh: GlowMesh, p: Vec3, phase: number) {
  const u = clamp(phase / 0.51),
    gain = clamp(u * 4);
  const r = 1.44 - 0.7 * u ** 3;
  seal(mesh, p, r, (1 - u * u) * 1.3, gain * (0.44 + 0.57 * u));
  for (let j = 0; j < 24; j++) {
    const progress = (u * 1.68 + hash(j * 37 + 8)) % 1;
    const fade = Math.sin(Math.PI * progress) * gain;
    const theta = (j * tau) / 24 - u * 1.91;
    const reach = r * (1.14 - 0.93 * progress);
    const h = 0.078 + progress * (0.67 + 0.7 * hash(j * 16 + 3));
    const star = polar(p, theta, reach, h);
    const tint = j % 3 ? jade : sun;
    mesh.stroke(
      star,
      polar(p, theta + 0.17, reach + 0.12, h * 0.818),
      0.017,
      tint,
      fade,
      0.017 * fade,
      0.007,
    );
    mesh.sprite(star, 0.073, tint, fade, 2);
  }
}

export function burst(mesh: GlowMesh, hit: Impact, t: number) {
  const { position: p, seed } = hit;
  const range = Math.max(0.14, hit.radius ?? 7.4);
  const u = clamp(t / 0.315);
  const r = range * (1 - 0.895 * (1 - u) ** 2);
  const wind = 1 - (1 - clamp(t / 0.771)) ** 3;
  const wave = clamp((0.58 - t) * 3.1);
  const dim = clamp((hit.life - t) / 0.722);
  seal(mesh, p, r * 0.953, -wind * 0.57, dim * 0.756);
  if (wave > 0) {
    mesh.ring(plus(p, up, 0.088), up, r * 0.984, r * 0.016, ice, 1.58 * wave, 72);
    mesh.ring(plus(p, up, 0.128), up, r * 0.933, r * 0.008, sun, 0.92 * wave, 72);
    const lift = (0.51 + 0.83 * Math.sin(Math.PI * clamp(t / 0.526))) * Math.min(1, 0.28 * r);
    for (let i = 0; i < 6; i++) crescent(mesh, p, (i * tau) / 6 + wind * 2.39, r, lift, wave);
  }
  for (let i = 0; i < 49; i++) {
    const k = seed + i * 13;
    const age = t / (0.61 + 0.51 * hash(k + 1));
    if (age >= 1) continue;
    const theta = tau * hash(k + 2) + age * 0.53;
    const radial = (0.38 + hash(k + 3) * 0.503) * r;
    const h = age * (1.49 + hash(k + 4) * 1.15);
    const pos = polar(p, theta, radial, h + 0.09);
    const start = polar(p, theta - 0.057, radial * 0.944, h * 0.81 + 0.028);
    const color = i % 3 ? sun : jade;
    const fade = clamp(1 - age) * 1.5;
    const w = Math.min(0.035, r * 0.029);
    mesh.stroke(pos, start, w, color, fade, 0.01 * fade, w * 0.12);
    mesh.sprite(pos, w * 2.12, color, fade, i % 3 ? 1 : 2);
  }
}
