import { surface, transform, type Vec3 } from "@crystal/geometry";
import { courts } from "./ground.ts";
import type { Site } from "./kit.ts";
import { Mason, radial, random, tau } from "./masonry.ts";

function leaves() {
  const patch = new Mason(),
    rng = random(811);
  const shades: Vec3[] = [
    [0.412, 0.065, 0.023],
    [0.762, 0.242, 0.026],
    [0.612, 0.376, 0.069],
    [0.263, 0.024, 0.009],
    [0.362, 0.179, 0.025],
  ];
  for (let i = 0; i < 31; i++) {
    const pigment = shades[Math.floor(rng(0, shades.length))];
    const w = rng(0.027, 0.067),
      length = rng(0.09, 0.203),
      curl = rng(0.002, 0.008);
    const mesh = surface(
      5,
      2,
      (u, v) => {
        const mid =
          (v * 2 - 1) * Math.sin(u * Math.PI) * (0.79 + 0.51 * u + 0.13 * Math.sin(22 * u + i + v));
        return [
          w * (mid + 0.42 * u * u),
          curl * (0.47 * Math.abs(mid) + u ** 3),
          length * (u - 0.5),
        ];
      },
      pigment,
    );
    const edge = rng(-1, 1);
    patch.add(
      mesh,
      [rng(-0.478, 0.492) * (1 - 0.61 * edge ** 2), rng(0.006, 0.012), edge],
      [0, rng(0, tau), 0],
    );
  }
  return patch.finish();
}

export function drift(site: Site) {
  const rng = random(2436);
  const patches: Float32Array[] = [];
  const place = (position: Vec3, yaw: number) => {
    patches.push(transform(position, [0, yaw, 0], [rng(0.61, 1.242), 1, rng(0.668, 1.142)]));
  };
  for (const side of [-1, 1]) {
    for (const start of [-30, 17.67]) {
      for (let z = start; z < start + 15.2; z += rng(0.898, 2.371)) {
        const x = rng(3.086, 4.799);
        place([side * x, 0, z], rng(-0.342, 0.382));
      }
    }
  }
  for (const { r, z } of courts) {
    for (let a = 0; a < tau; a += rng(0.127, 0.362)) {
      const p = radial(r - rng(1.679, 4.129), 0, a, z);
      if (Math.abs(p[0]) < 3.026) continue;
      place(p, a + 1.57 + rng(-0.41, 0.52));
    }
  }
  site.add("leaves", leaves(), patches);
}
