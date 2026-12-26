import { cylinder, sphere, surface, torus, transform, type Vec3 } from "@crystal/geometry";
import { skin } from "./body.ts";
import {
  black,
  carbon,
  frost,
  half,
  ivory,
  type Kit,
  mix,
  path,
  silver,
  tau,
  titanium,
  vermilion,
} from "./kit.ts";
import { objective } from "./optics.ts";

export function scanner(kit: Kit) {
  kit.add(
    "graphite",
    sphere(1, 44, 22),
    black,
    transform([0, 0, 0], [0, 0, 0], [0.324, 0.324, 0.265]),
  );
  const cradle = surface(52, 14, (u, v) => {
    const a = tau * u,
      b = mix(0.723, -0.584, v);
    const r = 0.337 * Math.cos(b);
    return [r * Math.sin(a), r * Math.cos(a), 0.312 * Math.sin(b)];
  });
  kit.add("ceramic", cradle, ivory);
  for (const z of [0.216, -0.168]) {
    kit.add(
      "alloy",
      torus(z > 0 ? 0.247 : 0.277, 0.016, 48, 7),
      titanium,
      transform([0, 0, z], [half, 0, 0]),
    );
  }
  objective(kit, transform([0, 0, 0.258], [half, 0, 0], 0.224));
}

export function yoke(kit: Kit) {
  kit.add("graphite", cylinder(0.096, 0.136, 0.216, 24), carbon, transform([0, 0.475, 0]));
  const arch = path(32, (t) => [0.393 * Math.cos(t * Math.PI), 0.403 * Math.sin(t * Math.PI), 0]);
  kit.line("alloy", arch, 0.058, titanium, 10);
  for (const sign of [-1, 1]) {
    kit.add(
      "graphite",
      cylinder(0.123, 0.123, 0.102, 24),
      black,
      transform([sign * 0.367, 0, 0], [0, 0, half]),
    );
    kit.add(
      "alloy",
      cylinder(0.081, 0.081, 0.047, 24),
      silver,
      transform([sign * 0.431, 0, 0], [0, 0, half]),
    );
    kit.add(
      "graphite",
      cylinder(0.052, 0.052, 0.021, 8),
      carbon,
      transform([sign * 0.451, 0, 0], [0, 0, half]),
    );
  }
}

export function cheek(kit: Kit) {
  const bay = (u: number, v: number, lift = 0): Vec3 => {
    const t = mix(0.102 + 0.053 * u, 0.273 + 0.072 * u, v);
    return skin(mix(1.128, 1.416, u), t, 0.013 + 0.019 * Math.sin(Math.PI * u) + lift);
  };
  kit.add(
    "graphite",
    surface(10, 30, (u, v) => bay(u, v)),
    black,
  );
  kit.line(
    "alloy",
    path(30, (t) => bay(0.052, t)),
    0.013,
    titanium,
  );
  kit.line(
    "ceramic",
    path(30, (t) => bay(0.967, t)),
    0.022,
    vermilion,
  );
  for (let i = 0; i < 4; i++) {
    kit.line(
      "light",
      path(7, (t) => bay(0.57, 0.061 + 0.16 * i + 0.128 * t, 0.008)),
      0.017,
      i === 3 ? [1, 0.29, 0.04] : frost,
      7,
    );
  }
  for (let i = 0; i < 5; i++) {
    kit.line(
      "alloy",
      path(6, (t) => bay(0.1 + 0.757 * t, 0.698 + i * 0.054, 0.009)),
      0.015,
      titanium,
      6,
    );
  }
  kit.line(
    "light",
    path(5, (t) => [0.021 + 0.103 * t, -0.101, 0.003 * t + 4.819]),
    0.011,
    [1, 0.424, 0.062],
    6,
  );
}
