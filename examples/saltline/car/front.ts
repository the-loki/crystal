import { torus, transform } from "@crystal/geometry";
import { deck, profile } from "./body.ts";
import { badge, face, honeycomb, panel } from "./fascia.ts";
import { type Color, dark, gold, grey, ink, type Kit, mix, path, steel, type Vec3 } from "./kit.ts";

const carbon: Color = [0.021, 0.024, 0.03];
const led: Color = [0.682, 0.866, 1];
const at = (x: number, y: number, h = 0.015) => face(1, x, y, h);
function hood(x: number, z: number, h: number) {
  return deck(z, x / profile(z, 1), h);
}
function light(u: number, v: number, h = 0) {
  const x = mix(0.433 + 0.09 * v, 0.81 + 0.044 * v, u);
  const z = 2.224 - 0.111 * u - 0.158 * v - 0.245 * u * v;
  return hood(x, z, h + 0.012);
}

function projector(kit: Kit, u: number, v: number, r: number) {
  const p = light(u, v, 0.005);
  kit.oval("trim", p, [r * 1.29, r * 0.93, r * 0.867], dark, [-0.4, 0, 0]);
  kit.add(
    "metal",
    torus(r, 0.0045, kit.detail(28, 12), 6),
    transform([p[0], p[1] + r * 0.399, p[2] + r * 0.426], [0.48, 0, 0]),
    steel,
  );
  kit.oval(
    "beam",
    [p[0], p[1] + r * 0.642, p[2] + r * 0.659],
    [r * 0.742, r * 0.395, r * 0.586],
    led,
    [0.48, 0, 0],
  );
}
function headlamps(kit: Kit) {
  const n = kit.detail(32, 12);
  kit.patch("trim", 34, 28, (u, v) => light(u, v), [0.004, 0.009, 0.018]);
  for (const s of [0, 1]) {
    kit.line(
      "trim",
      path(n, (t) => light(t, s)),
      0.012,
      dark,
    );
    kit.line(
      "trim",
      path(n, (t) => light(s, t)),
      0.011,
      dark,
    );
  }
  kit.line(
    "beam",
    path(n, (t) => light(t, 0.01, 0.013)),
    0.009,
    led,
  );
  kit.line(
    "beam",
    path(n, (t) => light(0.975, t * 0.849, 0.014)),
    0.008,
    led,
  );
  kit.line(
    "beam",
    path(n, (t) => light(t * 0.768, 0.18, 0.008)),
    0.003,
    led,
  );
  kit.line(
    "gold",
    path(n, (t) => light(0.03, 0.18 + 0.803 * t, 0.012)),
    0.0035,
    gold,
  );
  if (kit.hero) {
    for (let i = 0; i < 3; i++)
      projector(kit, 0.306 + i * 0.217, 0.424 + i * 0.057, 0.022 + i * 0.003);
    for (let i = 0; i < 6; i++) {
      const u = 0.19 + i * 0.124;
      kit.line("metal", [light(u, 0.812, 0.007), light(u + 0.087, 0.931, 0.006)], 0.004, grey);
    }
  }
}

function intake(kit: Kit) {
  const core = panel(
    kit,
    1,
    "trim",
    (u) => [u * 0.456, 0.185 + 0.023 * u],
    (u) => [u * 0.313, 0.362 + 0.017 * u],
    0.014,
    ink,
  );
  const outer = panel(
    kit,
    1,
    "trim",
    (u) => [0.492 + u * 0.341, 0.209 - 0.018 * u],
    (u) => [0.563 + u * 0.258, 0.383 + 0.083 * u],
    0.016,
    ink,
  );
  for (const p of [core, outer]) {
    for (const v of [0, 1])
      kit.line(
        "carbon",
        path(18, (t) => p(t, v)),
        0.013,
        carbon,
      );
    kit.line(
      "carbon",
      path(18, (t) => p(1, t)),
      0.016,
      carbon,
    );
  }
  kit.line(
    "carbon",
    path(18, (t) => outer(0, t)),
    0.017,
    carbon,
  );
  honeycomb(kit, 1, 0.02, 0.213, 11, 5, 0.022, 0.02, (x, y) => x < 0.42 - (y - 0.198) * 0.681);
  honeycomb(
    kit,
    1,
    0.547,
    0.235,
    8,
    6,
    0.023,
    0.024,
    (x, y) => x > 0.473 + y * 0.294 && x < 0.796 && y < 0.363 + (x - 0.56) * 0.244,
  );
  for (let i = 0; i < 3; i++) {
    const v = 0.274 + i * 0.203;
    kit.patch(
      "carbon",
      14,
      2,
      (u, t) => {
        const [x, y, z] = outer(u, v + t * 0.045);
        return [x, y, z + 0.023 + 0.047 * t];
      },
      carbon,
    );
    kit.line(
      "metal",
      path(12, (u) => {
        const [x, y, z] = outer(u, v + 0.042);
        return [x, y, z + 0.067];
      }),
      0.004,
      grey,
    );
  }
  kit.line(
    "trim",
    path(12, (t) => at(0.401 + t * 0.112, 0.4 - 0.211 * t, 0.042)),
    0.018,
    dark,
  );
  kit.line(
    "gold",
    path(12, (t) => at(0.405 + t * 0.11, 0.397 - 0.205 * t, 0.061)),
    0.0035,
    gold,
  );
}
function splitter(kit: Kit) {
  const lip = (u: number, v: number): Vec3 => {
    const x = 0.906 * u;
    return [x, 0.117 + 0.027 * u ** 4 + 0.006 * v, at(x, 0.15, mix(-0.18, 0.165, v))[2]];
  };
  kit.patch("carbon", 42, 4, lip, carbon);
  kit.line(
    "carbon",
    path(42, (t) => lip(t, 1)),
    0.023,
    carbon,
  );
  kit.line(
    "gold",
    path(42, (t) => {
      // End the stripe before the lip turns away from the nose.
      const [x, y, z] = lip(t * 0.72, 1);
      return [x, y + 0.013, z + 0.018];
    }),
    0.0024,
    gold,
  );
  kit.patch("carbon", 42, 4, (u, v) => at(0.876 * u, 0.115 + 0.067 * v, -0.011), dark);
  const end = (u: number, v: number): Vec3 => [
    0.914 + 0.011 * Math.sin(u * Math.PI) - 0.017 * v,
    0.129 + 0.012 * u + v * (0.041 + 0.109 * u ** 1.4),
    1.856 + 0.276 * u - 0.017 * v,
  ];
  kit.patch("carbon", 12, 5, end, carbon);
  kit.line(
    "carbon",
    path(12, (t) => end(t, 1)),
    0.008,
    carbon,
  );
  kit.line(
    "carbon",
    path(8, (t) => end(1, t)),
    0.009,
    carbon,
  );
  kit.patch(
    "carbon",
    14,
    6,
    (u, v) => {
      const [x, y, z] = end(u, 0);
      return [x - 0.146 * v, y - 0.02 * v, z];
    },
    dark,
  );
  if (kit.hero) {
    for (const p of [0.277, 0.841]) {
      const [x, y, z] = end(p, 0.64);
      kit.oval("metal", [x + 0.003, y, z], [0.004, 0.009, 0.009], steel);
    }
    kit.line(
      "gold",
      path(14, (t) => {
        const [x, y, z] = end(t, 0.783);
        return [x + 0.003, y, z];
      }),
      0.0033,
      gold,
    );
  }
  for (const y of [0.235, 0.327]) {
    const wing = (u: number, v: number): Vec3 => [
      0.801 + 0.079 * u + v * (0.043 + 0.043 * u),
      y + 0.016 * u + 0.057 * u * u + 0.014 * v,
      2.088 - 0.176 * u + 0.068 * v * (1 - 1.4 * u),
    ];
    kit.patch("carbon", 12, 4, wing, carbon);
    kit.line(
      "carbon",
      path(12, (t) => wing(t, 1)),
      0.0068,
      carbon,
    );
    kit.line(
      "carbon",
      path(6, (t) => wing(1, t)),
      0.007,
      carbon,
    );
  }
}

function scoops(kit: Kit) {
  const point = (u: number, v: number, h = 0) => {
    const z = mix(1.998, 1.337, v) - 0.167 * u;
    return hood(mix(0.131 + 0.039 * v, 0.308 + 0.064 * v, u), z, 0.009 + h);
  };
  kit.patch("carbon", 16, 24, (u, v) => point(u, v), ink);
  kit.line(
    "trim",
    path(28, (t) => point(0, t)),
    0.009,
    dark,
  );
  kit.line(
    "trim",
    path(28, (t) => point(1, t)),
    0.009,
    dark,
  );
  for (let i = 0; i < 5; i++) {
    const t = 0.183 + i * 0.119;
    kit.patch("carbon", 12, 2, (u, v) => point(u, t + 0.079 * v, 0.005 + 0.019 * v), carbon);
    if (kit.hero)
      kit.line(
        "metal",
        path(12, (u) => point(u, t + 0.079, 0.024)),
        0.003,
        grey,
      );
  }
  kit.line(
    "gold",
    path(42, (u) => hood(0.396 + 0.143 * u, 2.176 - 1.21 * u, 0.006)),
    0.004,
    gold,
  );
  kit.line(
    "trim",
    path(42, (u) => hood(0.38 + 0.143 * u, 2.176 - 1.213 * u, 0.005)),
    0.004,
    dark,
  );
}

export function nose(kit: Kit) {
  kit.both(() => {
    headlamps(kit);
    intake(kit);
    splitter(kit);
    scoops(kit);
  });
  badge(kit, (x, y) => at(x, 0.41 + y * 0.711, 0.018), 0.068);
}
