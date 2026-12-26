import { cylinder, lathe, surface, torus, transform, type Vec3 } from "@crystal/geometry";
import {
  amber,
  black,
  carbon,
  type Kit,
  mix,
  path,
  silver,
  tau,
  titanium,
  vermilion,
} from "./kit.ts";
import { turbine } from "./wing.ts";

function axis(height: number) {
  return transform([turbine[0], turbine[1] + height, turbine[2]]);
}
function at(angle: number, radius: number, h: number): Vec3 {
  return [
    turbine[0] + radius * Math.cos(angle),
    turbine[1] + h,
    turbine[2] + radius * Math.sin(angle),
  ];
}

function stator(kit: Kit) {
  for (let i = 0; i < 7; i++) {
    const support = surface(10, 10, (u, v) => {
      const a = ((i + 0.17 * Math.cos(tau * v) + 0.267 * u) * tau) / 7;
      return at(a, 0.134 + 0.852 * u, -0.144 + 0.026 * Math.sin(tau * v));
    });
    kit.add("graphite", support, carbon);
  }
  kit.add("alloy", cylinder(0.164, 0.239, 0.093, 48), titanium, axis(-0.138));
  kit.add("alloy", torus(0.158, 0.021, 48, 6), silver, axis(-0.174));
  kit.add("graphite", cylinder(0.133, 0.148, 0.065, 36), black, axis(-0.167));
}

export function intake(kit: Kit) {
  stator(kit);
  const collar = lathe(
    [
      [1.082, 0.068],
      [1.092, 0.178],
      [1.08, 0.197],
      [1.067, 0.207],
      [1.01, 0.207],
      [0.976, 0.164],
      [0.963, 0.113],
      [0.963, -0.122],
      [0.979, -0.177],
      [1.052, -0.179],
      [1.068, -0.14],
      [1.08, -0.049],
      [1.082, 0.068],
    ],
    92,
  );
  kit.add("alloy", collar, titanium, axis(0));
  kit.add("ceramic", torus(1.021, 0.019, 96, 8), vermilion, axis(0.206));
  for (const h of [-0.067, 0.137]) {
    kit.add("alloy", torus(0.965, 0.011, 96, 6), silver, axis(h));
  }
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    kit.add("graphite", cylinder(0.013, 0.013, 0.009, 8), black, transform(at(a, 1.057, 0.208)));
    if (i % 6 === 0) {
      kit.line(
        "light",
        path(7, (t) => at(a + 0.035 + t * 0.191, 1.017, 0.221)),
        0.009,
        amber,
        5,
      );
    }
  }
}

export function fan(kit: Kit) {
  for (let i = 0; i < 13; i++) {
    const blade = surface(
      13,
      14,
      (u, v) => {
        const r = mix(0.181, 0.947, u);
        const chord = 0.5 - 0.5 * Math.cos(tau * v);
        const a = ((i - chord * 0.829) * tau) / 13 + 0.348 * u * u;
        const y =
          0.129 * (chord - 0.5) * (1 - 0.671 * u) +
          0.043 * Math.sin(Math.PI * chord) +
          0.012 * Math.sin(tau * v);
        return [r * Math.cos(a), y, r * Math.sin(a)];
      },
      (u, v) => {
        if (u > 0.976) return silver;
        if (u > 0.891) return [0.361, 0.216, 0.093];
        return v < 0.078 ? silver : titanium;
      },
    );
    kit.add("alloy", blade, [1, 1, 1]);
  }
  kit.add("alloy", cylinder(0.237, 0.22, 0.156, 48), silver);
  kit.add("graphite", torus(0.231, 0.019, 48, 7), black, transform([0, 0.047, 0]));
  kit.add(
    "ceramic",
    lathe(
      [
        [0.22, 0.076],
        [0.209, 0.119],
        [0.137, 0.154],
        [0.093, 0.156],
        [0.077, 0.141],
      ],
      48,
    ),
    vermilion,
  );
  kit.add("alloy", cylinder(0.087, 0.085, 0.02, 16), titanium, transform([0, 0.141, 0]));
  kit.add("alloy", cylinder(0.046, 0.042, 0.029, 6), silver, transform([0, 0.152, 0]));
  kit.add("graphite", cylinder(0.024, 0.024, 0.016, 6), carbon, transform([0, 0.165, 0]));
}
