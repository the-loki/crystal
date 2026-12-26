import {
  basalt,
  bronze,
  curve,
  diamond,
  engine,
  Forge,
  gold,
  heat,
  iron,
  ivory,
  plate,
  rock,
  rust,
  spark,
  tau,
} from "./alloy.ts";

function body() {
  const f = new Forge();
  f.ell([0, 0.021, -0.061], [0.207, 0.182, 0.303], iron, undefined, 20);
  for (const s of [1, -1]) {
    f.leaf(
      [s * 0.084, 0.068, 0.198],
      [s * 0.259, 0.309, -0.269],
      [0.072 * s, 0.057, 0],
      0.069,
      ivory,
      [0.017 * s, 0.003, 0.066],
    );
    f.trace(
      curve([s * 0.091, 0.114, 0.217], [s * 0.177, 0.254, 0.161], [s * 0.259, 0.312, -0.27]),
      0.006,
      gold,
      12,
    );
    f.leaf(
      [0.112 * s, -0.08, -0.023],
      [0.169 * s, -0.33, -0.245],
      [0.056 * s, 0.016, 0],
      0.039,
      rust,
      [0.029 * s, -0.016, 0.022],
    );
    f.trace(
      curve([s * 0.163, -0.104, 0.036], [s * 0.196, -0.19, 0.068], [s * 0.112, -0.37, 0.184]),
      (t) => 0.039 * (1 - t) + 0.002,
      bronze,
      16,
    );
    f.trace(
      curve([s * 0.151, -0.103, 0.036], [s * 0.148, -0.212, 0.077], [s * 0.126, -0.291, 0.211]),
      (t) => 0.018 * (1 - t) + 0.003,
      ivory,
      12,
    );
  }
  engine(f, 0, 0.047, 0.224, 0.149, 12);
  for (const z of [-1, 1]) f.halo([0, 0.04, z * 0.064], 0.18, 0.012, bronze);
  f.leaf([0, 0.109, 0.183], [0, 0.243, -0.216], [0.087, 0, 0.012], 0.033, rock, [0, 0.038, 0.042]);
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.114;
    f.leaf(
      [0, 0.01, -0.14],
      [x, 0.059, -0.87 + Math.abs(x)],
      [0.064, 0, 0],
      0.014,
      basalt,
      [0, -0.064, 0],
    );
    f.wire(
      [
        [0, 0.021, -0.16],
        [x * 0.77, -0.01, -0.58],
        [x, 0.064, -0.87 + Math.abs(x)],
      ],
      0.0049,
      heat,
    );
  }
  return f.finish();
}

function cannon() {
  const f = new Forge();
  f.wire(
    [
      [0, -0.047, -0.219],
      [0, -0.043, 0.306],
    ],
    0.057,
    iron,
    12,
  );
  for (let i = 0; i < 5; i++)
    f.halo([0, -0.041, 0.069 * i], 0.063 - i * 0.004, 0.012, i % 2 ? bronze : heat, undefined, 17);
  for (let j = 0; j < 3; j++) {
    const fin = new Forge();
    fin.leaf(
      [0, 0.068, -0.059],
      [0, 0.062, 0.374],
      [0.043, 0, 0],
      0.024,
      bronze,
      [0, 0.025, 0.003],
    );
    fin.wire(
      [
        [0, 0.075, 0.031],
        [0, 0.1, 0.205],
        [0, 0.072, 0.349],
      ],
      0.007,
      heat,
      6,
    );
    f.add(fin.finish(), [0, -0.037, 0], [0, 0, Math.PI + (j * tau) / 3]);
  }
  f.halo([0, -0.036, 0.309], 0.041, 0.009, heat, undefined, 13);
  f.ell([0, -0.036, 0.31], [0.038, 0.038, 0.057], spark);
  return f.finish();
}

function inner() {
  const f = new Forge();
  f.wire(
    [
      [0, 0, 0],
      [0.449, 0.126, -0.083],
    ],
    0.048,
    iron,
  );
  for (let i = 0; i < 5; i++) {
    const x = 0.098 + i * 0.088,
      y = 0.034 + i * 0.024;
    f.leaf(
      [x - 0.048, y, -0.019],
      [x + 0.124, y - 0.38 - i * 0.03, -0.34 - i * 0.07],
      [0.073, 0.006, 0],
      0.025,
      i % 2 ? rust : ivory,
      [0.027, 0, -0.031],
    );
    f.trace(
      curve(
        [x, y, 0.029],
        [x + 0.126, y - 0.19, -0.129],
        [x + 0.124, y - 0.38 - i * 0.03, -0.334 - i * 0.07],
      ),
      0.006,
      bronze,
    );
  }
  f.trace(curve([0, -0.014, 0.021], [0.273, 0.104, 0.054], [0.479, 0.132, -0.047]), 0.014, gold);
  f.ell([0.433, 0.123, -0.076], [0.097, 0.096, 0.071], basalt);
  f.halo([0.426, 0.126, -0.019], 0.066, 0.014, bronze, undefined, 20);
  f.rivet([0.424, 0.132, 0.002], 0.031, heat);
  return f.finish();
}

function outer() {
  const f = new Forge();
  for (let i = 0; i < 7; i++) {
    const y = 0.112 - i * 0.098,
      x = 0.649 - i * 0.027;
    const wing = new Forge();
    plate(
      wing,
      [
        [0, 0.017],
        [0.182, 0.094],
        [x * 0.64, 0.071],
        [x, 0],
        [x * 0.63, -0.029],
        [0.178, -0.057],
      ],
      0,
      0.034,
      i % 2 ? ivory : rock,
      bronze,
    );
    wing.wire(
      [
        [0.119, 0.02, 0.003],
        [0.361, 0.035, 0.003],
        [x * 0.913, 0.006, 0.003],
      ],
      0.005,
      i % 2 ? heat : gold,
    );
    f.add(wing.finish(), [0, -0.018 * i, -0.029 * i], [0, 0.234 + i * 0.096, y * 1.79]);
  }
  return f.finish();
}

function iris() {
  const f = new Forge();
  f.halo([0, 0, 0], 0.255, 0.008, gold);
  for (let i = 0; i < 8; i++) {
    const angle = (i * tau) / 8;
    diamond(f, [0.253 * Math.cos(angle), 0.253 * Math.sin(angle), 0], 0.019, 0.029, heat);
  }
  return f.finish();
}
export function wingModel() {
  return { rig: body(), iris: iris(), cannon: cannon(), vanes: inner(), outer: outer() };
}
