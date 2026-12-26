import type { Vec3 } from "@crystal/geometry";
import type { Impact } from "./impact.ts";
import { blend, clamp, cross, hash, ice, lateral, plus, tau, unit, up } from "./light.ts";
import type { GlowMesh } from "./mesh.ts";

// Forks are anchored to a noisy 3D polyline. Only the width faces the camera.
export function arc(
  mesh: GlowMesh,
  start: Vec3,
  end: Vec3,
  color: Vec3,
  width: number,
  seed: number,
  power: number,
  n = 12,
  style = 0,
) {
  const axis = unit(plus(end, start, -1)),
    side = lateral(axis),
    crossed = cross(axis, side);
  const amp = Math.hypot(...plus(end, start, -1)) / n;
  let p = start;
  for (let i = 1; i <= n; i++) {
    const k = seed + i * 3;
    const t = i / n;
    const wobble = amp * Math.sin(t * Math.PI);
    const b = plus(
      plus(blend(start, end, t), side, (hash(k) - 0.5) * wobble * 1.6),
      crossed,
      (hash(k + 1) - 0.5) * wobble * 1.8,
    );
    const w = width * (1 - 0.48 * t);
    mesh.stroke(p, b, w, color, power, power * 0.86, w * 0.91, style);
    if (n > 10 && hash(k + 2) < 0.27 && i < n - 1) {
      const edge = plus(plus(p, side, (hash(k + 128) - 0.5) * amp * 7.5), axis, amp * 2.23);
      arc(mesh, p, edge, color, w * (style === 13 ? 0.11 : 0.38), k + 1000, power * 0.67, 5);
    }
    p = b;
  }
}

function fracture(
  mesh: GlowMesh,
  hit: Impact,
  t: number,
  center: Vec3,
  color: Vec3,
  radius: number,
) {
  const { seed } = hit;
  const n = hit.kind === "slam" ? 9 : 5;
  const energy = clamp((hit.life - t) / 1.43) * (0.143 + 1.87 * Math.exp(-t * 1.46));
  const reach = clamp(t * 5 + 0.26);
  for (let j = 0; j < n; j++) {
    const theta = (tau * (j + hash(seed + j) * 0.63)) / n;
    const normal: Vec3 = [Math.cos(theta), 0, -Math.sin(theta)];
    const dir: Vec3 = [Math.sin(theta), 0, Math.cos(theta)];
    const length = (0.53 + 0.44 * hash(seed + 442 + j)) * radius;
    let p = center;
    function line(a: Vec3, b: Vec3, w: number) {
      mesh.quad(
        7,
        plus(a, normal, -w),
        plus(a, normal, w),
        plus(b, normal, -w * 0.78),
        plus(b, normal, w * 0.78),
        color,
        energy,
        energy * 0.93,
      );
    }
    for (let i = 1; i <= 8; i++) {
      const k = seed + j * 79 + i * 113;
      const u = i / 8;
      const w = (1.23 - u) * 0.029 * radius;
      const d = length * reach * u;
      const q = plus(plus(center, dir, d), normal, (hash(k) - 0.5) * length * 0.138);
      line(p, q, w);
      if (i > 2 && hash(k + 9) < 0.36)
        line(p, plus(q, normal, (hash(k + 18) - 0.5) * length * 0.45), w * 0.57);
      p = q;
    }
  }
}

function lightning(mesh: GlowMesh, hit: Impact, t: number, center: Vec3, color: Vec3) {
  const seed = hit.seed;
  const energy = clamp(1 - t / 0.436) ** 1.3;
  const peak = energy * (0.83 + 0.17 * Math.cos(t * 49));
  const dx = hash(seed + 174) * 4.6 - 2.3;
  const dz = hash(seed + 209) * 3.1 - 1.55;
  const source = plus(center, [dx, 12, dz]);
  const end = plus(center, up, 0.27);
  const split = plus(center, [dx * 0.33 + 0.55, 3.41, dz * 0.46 - 0.31]);
  const elbow = plus(center, [dx * 0.47 - 0.71, 6.15, dz * 0.55 + hash(seed + 1) * 0.96]);
  const width = (0.283 + 0.128 * peak) * hit.power;
  arc(mesh, end, split, color, width, seed, 3.1 * peak, 12, 13);
  arc(mesh, split, elbow, color, width * 0.88, seed + 93, 2.75 * peak, 11, 13);
  arc(mesh, elbow, source, color, width * 0.77, seed + 193, 2.4 * peak, 16, 13);
  arc(mesh, split, plus(center, [2.57, 4.78, 0.59]), color, 0.067, seed + 44, 1.2 * peak, 12);
  arc(mesh, elbow, plus(center, [-2.57, 3.516, -0.47]), color, 0.052, seed + 82, 1.17 * peak, 12);
  mesh.sprite(end, 0.67 * hit.power, ice, 2.7 * energy);
}

export function rupture(mesh: GlowMesh, hit: Impact, t: number, ground: number, color: Vec3) {
  const [x, , z] = hit.position;
  const p: Vec3 = [x, ground + 0.023, z];
  const slam = hit.kind === "slam";
  const radius = hit.radius ?? (slam ? 2.42 : 1.38) * hit.power;
  fracture(mesh, hit, t, p, color, radius);
  if (!slam && t < 0.44) lightning(mesh, hit, t, p, color);
  if (t > (slam ? 0.719 : 0.46)) return;
  const age = clamp(t / (slam ? 0.719 : 0.46));
  const gain = (1 - age) ** 1.37;
  const rr = (0.082 + 0.918 * (1 - (1 - age) ** 2)) * radius;
  const main = plus(p, up, 0.013);
  // Both fronts share one planar decal. The shader reconstructs their radii from age.
  const corner = (u: number, v: number): Vec3 => [
    x + 1.09 * radius * u,
    main[1],
    z + 1.09 * radius * v,
  ];
  mesh.quad(12, corner(-1, -1), corner(-1, 1), corner(1, -1), corner(1, 1), color, 1 + age);
  for (let i = 0; i < 26; i++) {
    const a = (i * tau) / 26;
    const edge: Vec3 = plus(p, [Math.sin(a), 0, Math.cos(a)], rr);
    const size = (0.014 + hash(hit.seed + i) * 0.132) * radius;
    mesh.stroke(
      edge,
      plus(edge, up, size * (1 - age)),
      size * 0.42,
      color,
      gain * 0.56,
      0.01,
      0.017,
    );
  }
}
