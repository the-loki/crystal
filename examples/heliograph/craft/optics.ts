import { cylinder, multiply, sphere, surface, torus, transform, tube } from "@crystal/geometry";
import { skin } from "./body.ts";
import {
  amber,
  black,
  carbon,
  cobalt,
  frost,
  type Kit,
  mix,
  path,
  silver,
  tau,
  titanium,
} from "./kit.ts";

// Local +Y points out through the objective.
export function objective(kit: Kit, model: Float32Array) {
  const at = (y: number) => multiply(model, transform([0, y, 0]));
  kit.add("graphite", cylinder(1, 0.949, 0.162, 48), black, at(0));
  kit.add("alloy", torus(0.922, 0.038, 48, 7), titanium, at(0.078));
  kit.add("alloy", torus(0.755, 0.031, 48, 7), [0.357, 0.224, 0.09], at(0.087));
  kit.add(
    "optic",
    sphere(1, 36, 16),
    cobalt,
    multiply(model, transform([0, 0.071, 0], [0, 0, 0], [0.715, 0.078, 0.715])),
  );
  for (let i = 0; i < 3; i++) {
    const arc = surface(12, 4, (u, v) => {
      const a = tau * (i / 3 + u * 0.19);
      const r = 0.839 - 0.03 * Math.cos(Math.PI * v);
      const cap = Math.min(1, u * 12, (1 - u) * 12);
      const h = 0.064 + (0.012 + 0.035 * Math.sin(Math.PI * v)) * cap;
      return [r * Math.cos(a), h, r * Math.sin(a)];
    });
    kit.add("light", arc, frost, model);
  }
}

function shield(u: number, v: number, glass: boolean) {
  const a = 2 * u - 1;
  const t = mix(0.132 + 0.047 * a * a, 0.411 - 0.049 * a * a, v);
  const lift = 0.029 + 0.128 * (1 - a * a) * Math.sin(Math.PI * v);
  return skin(a * mix(1.065, 0.64, v), t, glass ? lift : 0.008);
}

function frame(kit: Kit) {
  kit.add(
    "graphite",
    surface(48, 36, (u, v) => shield(u, v, false)),
    black,
  );
  kit.add(
    "visor",
    surface(48, 36, (u, v) => shield(u, v, true)),
    cobalt,
  );
  for (const k of [0, 1]) {
    const rail = path(36, (t) => shield(k, t, true));
    kit.line(
      "graphite",
      path(48, (t) => shield(t, k, true)),
      0.037,
      black,
    );
    // A metal bead and its black gasket share one continuous section.
    const edge = tube(rail, 0.042, 14);
    const v = edge.vertices;
    for (let i = 0; i < v.length; i += 12) {
      const outer = (k ? 1 : -1) * v[i + 3] + 0.5 * v[i + 4];
      v.set(outer > 0.94 ? titanium : black, i + 8);
    }
    kit.add("alloy", edge, [1, 1, 1]);
  }
  for (const k of [0.197, 0.76]) {
    kit.line(
      "alloy",
      path(36, (t) => shield(t, k, true)),
      0.017,
      carbon,
    );
  }
}

export function observatory(kit: Kit) {
  frame(kit);
  trunk(kit);
  objective(kit, transform([0, 0.636, 3.482], [0.25, 0, 0], 0.389));
  for (const sign of [-1, 1]) {
    objective(
      kit,
      transform([sign * 0.297, 0.836, 2.651], [0.217, 0, 0], sign > 0 ? 0.191 : 0.165),
    );
    for (let row = 0; row < 5; row++) {
      const a = sign * (0.539 + row * 0.035);
      kit.line(
        "alloy",
        path(16, (v) => skin(a, mix(0.224 + 0.002 * row, 0.3 - 0.003 * row, v), 0.026)),
        0.011,
        row === 2 ? silver : titanium,
        5,
      );
    }
    kit.line(
      "light",
      path(16, (v) => skin(sign * 0.614, mix(0.223, 0.27, v), 0.043)),
      0.007,
      frost,
      5,
    );
  }
}
function trunk(kit: Kit) {
  for (let i = 0; i < 7; i++) {
    const t = 0.357 + 0.0041 * i;
    kit.line(
      "alloy",
      path(12, (u) => skin(mix(-0.291, 0.29, u), t, 0.023)),
      0.009,
      titanium,
      6,
    );
  }
  for (let i = 0; i < 3; i++) {
    const a = 0.546 + 0.022 * i;
    const wire = path(20, (t) => skin(a - 0.261 * t * t, 0.296 + 0.068 * t, 0.027));
    kit.line("alloy", wire, 0.008, i === 1 ? amber : titanium, 6);
  }
  for (let i = 0; i < 8; i++) {
    const a = -0.366 + 0.108 * i;
    kit.line(
      "light",
      path(6, (t) => skin(a + 0.024 * t, 0.188, 0.023)),
      0.005,
      i % 3 === 0 ? amber : frost,
      5,
    );
  }
}
