import { deck, profile, side } from "./body.ts";
import {
  type Color,
  curve,
  dark,
  gold,
  grey,
  ink,
  type Kit,
  mix,
  path,
  steel,
  type Vec3,
} from "./kit.ts";
import { letters } from "./type.ts";

const carbon: Color = [0.026, 0.028, 0.035];
function sill(kit: Kit) {
  const blade = (u: number, v: number, offset = 0): Vec3 => {
    const z = mix(-0.99, 0.99, u);
    const x = mix(0.767, 0.956 - 0.021 * Math.sin(Math.PI * u), v);
    return [x, 0.114 + 0.026 * v + 0.042 * (1 - u) ** 6 + offset, z];
  };
  kit.patch("carbon", 44, 4, (u, v) => blade(u, v), carbon);
  kit.patch("carbon", 44, 4, (u, v) => blade(u, 1, 0.031 * v), carbon);
  kit.line(
    "carbon",
    path(46, (u) => blade(u, 1)),
    0.014,
    carbon,
  );
  kit.line(
    "gold",
    path(48, (u) => blade(u, 1, 0.024)),
    0.0047,
    gold,
  );
  for (const t of [0, 1]) {
    kit.strip(
      "carbon",
      path(6, (v) => blade(t, v)),
      path(6, (v) => blade(t, v, 0.032)),
      carbon,
    );
  }
  kit.strip(
    "carbon",
    [
      [0.947, 0.162, -0.947],
      [0.926, 0.152, -0.534],
    ],
    [
      [0.937, 0.293, -0.919],
      [0.91, 0.156, -0.507],
    ],
    carbon,
  );
  kit.line(
    "gold",
    [
      [0.941, 0.295, -0.92],
      [0.909, 0.158, -0.507],
    ],
    0.004,
    gold,
  );
  kit.patch("trim", 26, 4, (u, v) => side(mix(-0.99, 0.99, u), 0.156 + 0.047 * v, 0.004), ink);
}

function inlet(kit: Kit) {
  const point = (u: number, v: number, offset = 0) => {
    const t = mix(-0.886, -0.369, u);
    const z = t + 0.165 * (1 - v) * (1 - u) - 0.058 * Math.sin(v * Math.PI) * (1 - u);
    const y = mix(0.25 + 0.173 * u, 0.682 - 0.127 * u, v);
    return side(z, y, offset);
  };
  kit.patch("trim", 31, 26, (u, v) => point(u, v, 0.012), ink);
  kit.line(
    "carbon",
    path(28, (t) => point(0.034 + 0.966 * t, 1, 0.024)),
    0.018,
    carbon,
  );
  kit.line(
    "carbon",
    path(28, (t) => point(0, t, 0.024)),
    0.023,
    carbon,
  );
  kit.oval("carbon", point(0, 1, 0.024), [0.023, 0.024, 0.027], carbon);
  kit.oval("carbon", point(1, 1, 0.024), [0.018, 0.018, 0.018], carbon);
  kit.line(
    "gold",
    path(28, (t) => point(0.073 + 0.862 * t, 1, 0.042)),
    0.0034,
    gold,
  );
  for (let i = 1; i <= kit.detail(5, 3); i++) {
    const t = i / kit.detail(6, 4);
    kit.patch("carbon", 21, 2, (u, v) => point(0.909 * u, t + 0.071 * v, 0.019 + 0.02 * v), carbon);
    if (kit.hero)
      kit.line(
        "metal",
        path(22, (u) => point(0.916 * u, t + 0.07, 0.041)),
        0.003,
        grey,
      );
  }
  const vane = (u: number, v: number) => {
    const z = mix(-0.772, -0.249, u) + 0.009 * v;
    const y = mix(0.232, 0.575, u) - 0.057 * v + 0.014 * Math.sin(u * Math.PI);
    const x = 0.006 + 0.092 * Math.sin(u * Math.PI) ** 2 * (1 - v * 0.71);
    return side(z, y, x);
  };
  kit.patch("paint", 41, 7, vane);
  kit.line(
    "paint",
    path(31, (t) => vane(t, 0)),
    0.016,
  );
  kit.oval("paint", vane(1, 0), [0.016, 0.016, 0.016]);
  kit.line(
    "carbon",
    path(31, (t) => vane(t, 1)),
    0.014,
    carbon,
  );
  kit.line(
    "gold",
    path(32, (t) => {
      const [x, y, z] = vane(0.08 + 0.846 * t, 0.219);
      return [x + 0.008, y, z];
    }),
    0.0033,
    gold,
  );
}

function seams(kit: Kit) {
  const rail = (z: number) => profile(z, 4);
  const points = curve(
    [
      [0.754, rail(0.754), 0],
      [0.796, 0.57, 0],
      [0.81, 0.364, 0],
      [0.721, 0.248, 0],
      [0.482, 0.219, 0],
      [-0.202, 0.216, 0],
      [-0.433, 0.246, 0],
      [-0.411, 0.325, 0],
      [-0.289, 0.452, 0],
      [-0.271, 0.539, 0],
      [-0.366, 0.632, 0],
      [-0.437, rail(-0.437), 0],
    ],
    kit.detail(7, 3),
  );
  kit.line(
    "trim",
    points.map(([z, y]) => side(z, y, 0.003)),
    0.0045,
    ink,
    6,
  );
  for (const z of [0.754, -0.437]) {
    kit.line(
      "trim",
      path(20, (t) => deck(z, mix(1, 0.779, t * t), 0.003)),
      0.0042,
      ink,
      6,
    );
  }
  for (const y of [0.236, 0.248]) {
    kit.line(
      "gold",
      path(42, (u) => side(mix(-0.329, 0.716, u), y + 0.019 * u, 0.004)),
      0.0028,
      gold,
      5,
    );
  }
  const handle = path(16, (t) => side(mix(-0.268, -0.107, t), 0.607 - 0.009 * t, 0.008));
  kit.line("trim", handle, 0.016, ink, 10);
  kit.line(
    "metal",
    handle.slice(1, -1).map(([x, y, z]) => [x + 0.014, y + 0.004, z]),
    0.0065,
    steel,
  );
}

function mirror(kit: Kit) {
  const center: Vec3 = [1.023, 0.821, 0.473];
  const arm: Vec3[] = [
    [0.722, 0.755, 0.593],
    [0.783, 0.759, 0.578],
    [0.908, 0.796, 0.498],
    [0.998, 0.796, 0.479],
  ];
  kit.line("carbon", curve(arm, 5), 0.022, carbon, 12);
  kit.oval("trim", center, [0.127, 0.059, 0.076], dark, [0, -0.27, 0.018]);
  kit.oval(
    "paint",
    [1.026, 0.841, 0.482],
    [0.124, 0.045, 0.076],
    [0.993, 0.98, 0.97],
    [0, -0.27, 0.04],
  );
  kit.oval(
    "metal",
    [1.038, 0.816, 0.414],
    [0.106, 0.039, 0.019],
    [0.34, 0.422, 0.541],
    [0, -0.259, 0.063],
  );
  kit.line(
    "beam",
    path(16, (t) => [
      1.01 + 0.126 * Math.sin(t * 1.49),
      0.832 + 0.008 * t,
      0.488 + 0.069 * Math.cos(t * 1.49) + 0.029 * t,
    ]),
    0.004,
    [0.635, 0.246, 0.019],
    6,
  );
}

function number(kit: Kit, sign: number) {
  const map = (u: number, v: number): Vec3 => {
    const [x, y, z] = side(
      0.244 - sign * ((u - 0.5) * 0.323 + 0.041 * (v - 0.5)),
      0.376 + v * 0.153,
      0.0029,
    );
    return [sign * x, y, z];
  };
  const shade: Color = [1, 0.749, 0.28];
  const outer = [
    [0, 0.21],
    [0, 0.79],
    [0.093, 1],
    [0.36, 1],
    [0.452, 0.79],
    [0.452, 0.21],
    [0.36, 0],
    [0.093, 0],
  ];
  const inner = [
    [0.087, 0.265],
    [0.087, 0.735],
    [0.13, 0.836],
    [0.321, 0.836],
    [0.366, 0.735],
    [0.366, 0.265],
    [0.321, 0.169],
    [0.13, 0.169],
  ];
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i],
      b = outer[(i + 1) % 8],
      c = inner[i],
      d = inner[(i + 1) % 8];
    kit.patch(
      "trim",
      6,
      2,
      (u, v) =>
        map(
          mix(mix(a[0], b[0], u), mix(c[0], d[0], u), v),
          mix(mix(a[1], b[1], u), mix(c[1], d[1], u), v),
        ),
      shade,
    );
  }
  kit.patch("trim", 12, 2, (u, v) => map(0.535 + 0.465 * u, 0.837 + 0.163 * v), shade);
  kit.patch("trim", 12, 4, (u, v) => map(0.596 + 0.307 * u + 0.097 * v, 0.837 * u), shade);
  const label = (u: number, v: number): Vec3 => {
    const [x, y, z] = side(
      0.254 - sign * ((u - 0.5) * 0.277 + 0.004 * v),
      0.314 + 0.033 * v,
      0.0029,
    );
    return [x * sign, y, z];
  };
  letters(kit, "trim", "SALTLINE", label, 0.0022, [0.95, 0.719, 0.365], 3);
}

export function doors(kit: Kit) {
  kit.both(() => {
    sill(kit);
    inlet(kit);
    seams(kit);
    mirror(kit);
  });
  if (kit.hero) for (const sign of [-1, 1]) number(kit, sign);
}
