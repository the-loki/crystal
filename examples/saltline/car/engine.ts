import { deck, profile } from "./body.ts";
import { type Color, curve, dark, gold, grey, ink, type Kit, mix, path, steel } from "./kit.ts";

const red: Color = [0.684, 0.033, 0.012];
function engineBank(kit: Kit) {
  kit.block("carbon", [0.247, 0.798, -0.99], [0.181, 0.155, 0.562], dark, 0.052);
  kit.block("trim", [0.252, 0.864, -0.99], [0.147, 0.063, 0.451], red, 0.022, [-0.024, 0, -0.089]);
  kit.block(
    "metal",
    [0.259, 0.897, -1.005],
    [0.071, 0.01, 0.335],
    grey,
    0.004,
    [-0.024, 0, -0.089],
  );
  for (let i = 0; i < 4; i++) {
    const z = -1.154 + i * 0.106;
    const manifold = curve([
      [0.073, 0.863, z],
      [0.127, 0.906, z + 0.007],
      [0.17, 0.89, z + 0.015],
      [0.209, 0.872, z + 0.016],
    ]);
    kit.line("metal", manifold, 0.038, [0.452, 0.475, 0.52], 14);
    kit.line("carbon", manifold.slice(6, 10), 0.039, dark, 14);
    for (const x of [0.23, 0.289]) kit.oval("metal", [x, 0.905, z], [0.006, 0.004, 0.006], steel);
  }
  for (const h of [-1, 1]) {
    kit.line(
      "gold",
      [
        [0.26 + h * 0.015, 0.906, -1.148],
        [0.26 + h * 0.015, 0.911, -0.861],
      ],
      0.0033,
      gold,
    );
  }
  const pipe = curve([
    [0.314, 0.866, -0.774],
    [0.371, 0.908, -0.851],
    [0.37, 0.879, -1.137],
    [0.31, 0.824, -1.3],
    [0.066, 0.815, -1.323],
  ]);
  kit.line("metal", pipe, 0.029, grey, 12);
  for (const i of [3, 15, 20]) kit.line("metal", pipe.slice(i, i + 2), 0.031, steel, 10);
}

export function powertrain(kit: Kit) {
  kit.both(() => {
    kit.patch(
      "carbon",
      28,
      24,
      (u, v) => {
        const z = mix(-1.516 + 0.106 * v * v, -0.577, u);
        return deck(z, (v * (0.478 + 0.205 * u)) / profile(z, 1), 0.012);
      },
      ink,
    );
  });
  if (!kit.hero) return;
  kit.block("metal", [0, 0.813, -1.323], [0.179, 0.056, 0.073], grey, 0.021);
  kit.block("trim", [0, 0.859, -0.977], [0.179, 0.13, 0.462], dark, 0.032);
  for (const x of [-0.042, 0, 0.042]) {
    kit.line(
      "metal",
      [
        [x, 0.926, -1.159],
        [x, 0.926, -0.783],
      ],
      0.006,
      steel,
    );
  }
  kit.both(() => {
    engineBank(kit);
    kit.line(
      "metal",
      curve([
        [0.409, 1.012, -0.667],
        [0, 0.992, -0.904],
        [-0.333, 0.933, -1.148],
      ]),
      0.014,
      steel,
      12,
    );
    kit.block("trim", [0.333, 0.898, -1.148], [0.059, 0.084, 0.073], dark, 0.011);
    kit.block("trim", [0.407, 1.016, -0.673], [0.061, 0.048, 0.066], dark, 0.012);
    kit.block("trim", [0.4, 0.835, -1.333], [0.065, 0.048, 0.083], dark, 0.014);
    kit.line(
      "carbon",
      path(20, (t) => [0.525 * t, 0.992 + 0.068 * Math.cos(t * 1.39), -0.58]),
      0.016,
      dark,
    );
    kit.line(
      "metal",
      [
        [0.525, 1.004, -0.58],
        [0.591, 0.809, -0.639],
      ],
      0.015,
      grey,
    );
    kit.line(
      "carbon",
      [
        [0.509, 0.987, -0.592],
        [-0.472, 0.789, -0.612],
      ],
      0.015,
      dark,
    );
  });
  kit.oval("metal", [0, 0.993, -0.904], [0.051, 0.019, 0.047], grey);
  kit.oval("gold", [0, 1.011, -0.904], [0.028, 0.006, 0.028], gold);
}
