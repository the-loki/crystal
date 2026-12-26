import type { Vec3 } from "@crystal/geometry";
import {
  black,
  boot,
  brass,
  bronze,
  curve,
  Forge,
  glow,
  gold,
  hide,
  jade,
  pale,
  pearl,
  profile,
  red,
  silk,
  tau,
} from "./forge.ts";

function lamella(f: Forge, i: number, y: number, w: number, d: number) {
  for (const face of [0, Math.PI]) {
    const arc = (a: number, k: number) =>
      profile([y + 0.026 + k, w + 0.009, d + 0.009, 0, 0.032], face + a);
    f.leaf(arc(0, -0.011), arc(0, 0.043), [0.011, 0, 0], 0.0038, gold);
    for (const side of [-1, 1]) {
      f.trace(
        (t) => arc(side * (0.047 + 0.716 * t), 0.001 + Math.sin(Math.PI * t) * 0.019),
        0.0018,
        brass,
        15,
      );
      f.trace(
        (t) => arc(side * (0.058 + 0.789 * t), 0.009 + Math.sin(Math.PI * t) * 0.022),
        0.0014,
        gold,
        16,
      );
      for (let j = 0; j < 4; j++) {
        const a = 0.791 + 0.187 * j;
        f.wire(
          [arc(a * side, 0.014), arc((a + 0.058) * side, 0.004), arc((a + 0.116) * side, 0.015)],
          0.0016,
          i % 2 ? brass : gold,
          5,
        );
      }
      f.rivet(arc(side * 0.465, 0.009), 0.0036, pale);
    }
  }
}

function conduit(f: Forge, front: number) {
  const y = 0.42,
    z = front * 0.15;
  f.ell([0, y, z], [0.101, 0.101, 0.032], black, undefined, 32);
  for (const [radius, width, c, d] of [
    [0.094, 0.008, brass, 0.012],
    [0.083, 0.003, pale, 0.021],
    [0.064, 0.005, gold, 0.027],
    [0.052, 0.004, jade, 0.031],
    [0.043, 0.002, glow, 0.033],
  ] as const) {
    f.halo([0, y, z + d * front], radius, width, c);
  }
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      x = Math.sin(a),
      h = Math.cos(a);
    f.rivet([0.089 * x, y + 0.089 * h, z + 0.022 * front], 0.0037, pale);
    f.leaf(
      [0.051 * x, y + 0.051 * h, z + 0.035 * front],
      [0.081 * x, y + 0.081 * h, z + 0.025 * front],
      [0.009 * h, -0.009 * x, 0],
      0.004,
      i % 3 ? gold : glow,
    );
  }
  f.ell([0, y, z + 0.033 * front], [0.039, 0.04, 0.023], jade, undefined, 16);
  f.ell([0, y, z + 0.044 * front], [0.025, 0.033, 0.018], glow, undefined, 12);
  f.ell([0, y, z + 0.059 * front], [0.009, 0.021, 0.005], pearl);
}

function breast(f: Forge) {
  f.shell(
    [
      [0.173, 0.116, 0.102],
      [0.264, 0.15, 0.108],
      [0.352, 0.194, 0.129, 0.004],
      [0.42, 0.207, 0.149],
      [0.48, 0.213, 0.132],
      [0.528, 0.188, 0.099],
      [0.548, 0.111, 0.078],
    ],
    black,
    40,
  );
  for (let i = 0; i < 4; i++) {
    const y = 0.065 + i * 0.058,
      w = 0.133 + i * 0.014,
      d = 0.109 + i * 0.008;
    f.shell(
      [
        [y, 0.91 * w, 0.98 * d, 0, 0.03],
        [y + 0.003, w, d, 0, 0.033],
        [y + 0.018, w + 0.004, d + 0.006, 0, 0.032],
        [y + 0.081, w + 0.009, d + 0.006, 0, 0.021],
      ],
      i === 0 ? black : bronze,
    );
    f.edge([y + 0.011, w + 0.003, d + 0.004, 0, 0.034], 0.0042, i % 2 ? gold : brass);
    f.edge([y + 0.022, w + 0.005, d + 0.006, 0, 0.032], 0.0019, brass);
    if (i > 0) lamella(f, i, y, w, d);
    for (const s of [-1, 1]) {
      f.rivet([s * (w - 0.024), y + 0.03, 0.061], 0.0045);
      f.leaf(
        [0.035 * s, y + 0.002, d + 0.007],
        [s * (w - 0.029), y + 0.062, 0.081],
        [0, 0.009, 0.002],
        0.004,
        i % 2 ? brass : jade,
      );
    }
  }
  f.shell(
    [
      [0.332, 0.174, 0.126, 0, 0.05],
      [0.361, 0.2, 0.141, 0, 0.059],
      [0.424, 0.214, 0.157, 0, 0.033],
      [0.498, 0.222, 0.139],
      [0.538, 0.165, 0.102],
      [0.555, 0.082, 0.082],
    ],
    bronze,
    44,
  );
  for (const d of [-1, 1]) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const a: Vec3 = [s * (0.01 + i * 0.029), 0.271 + i * 0.034, d * (0.147 + 0.005 * i)];
        const b: Vec3 = [s * (0.167 + i * 0.021), 0.37 + i * 0.059, d * (0.102 - 0.023 * i)];
        f.leaf(a, b, [-s * 0.009, 0.031, 0], 0.013, i === 1 ? jade : black, [
          0.009 * s,
          0,
          0.02 * d,
        ]);
        const seam = curve(
          [a[0], a[1] + 0.007, a[2] + 0.006 * d],
          [0.141 * s, 0.332 + i * 0.051, 0.189 * d],
          b,
        );
        f.trace(seam, (t) => 0.002 + 0.003 * Math.sin(t * Math.PI), i === 1 ? pale : brass, 15);
        for (const t of [0.56, 0.72, 0.88]) f.rivet(seam(t), 0.004, gold);
      }
      f.trace(
        curve(
          [s * 0.043, 0.493, d * 0.14],
          [s * 0.117, 0.535, d * 0.141],
          [0.207 * s, 0.521, d * 0.067],
        ),
        0.014,
        hide,
      );
      f.trace(
        curve(
          [s * 0.043, 0.497, d * 0.152],
          [s * 0.12, 0.538, d * 0.151],
          [0.207 * s, 0.526, d * 0.079],
        ),
        0.0034,
        gold,
      );
      f.halo([s * 0.15, 0.505, d * 0.125], 0.025, 0.004, brass);
      f.ell([s * 0.15, 0.505, d * 0.125], [0.019, 0.019, 0.012], gold);
    }
    conduit(f, d);
  }
}

function scarf(f: Forge) {
  f.shell(
    [
      [0.512, 0.109, 0.096],
      [0.535, 0.146, 0.11],
      [0.556, 0.122, 0.113],
      [0.584, 0.083, 0.076],
      [0.643, 0.065, 0.057],
    ],
    boot,
  );
  for (let i = 0; i < 5; i++) {
    const y = 0.534 + 0.014 * i,
      r = 0.134 - i * 0.009;
    const layer = (t: number): Vec3 => [
      r * Math.sin(tau * t),
      y - 0.012 * Math.sin(tau * t + i * 0.79) - 0.018 * Math.cos(2 * tau * t),
      0.88 * r * Math.cos(tau * t),
    ];
    f.trace(layer, 0.016 + (4 - i) * 0.002, i % 2 ? red : silk, 44, 10);
    if (i === 3)
      f.trace(
        (t) => {
          const [x, v, z] = layer(t);
          return [x * 1.145, v + 0.007, z * 1.145];
        },
        0.0028,
        gold,
        42,
      );
  }
  for (const side of [-1, 1]) {
    const x = side * 0.15,
      y = side > 0 ? 0.553 : 0.518,
      z = -0.151;
    f.ell([x, y, z + 0.027], [0.065, 0.061, 0.063], silk);
    f.ell([x, y, z - 0.023], [0.053, 0.052, 0.019], bronze);
    f.halo([x, y, z - 0.04], 0.042, 0.0056, gold);
    f.halo([x, y, z - 0.046], 0.029, 0.0028, brass);
    f.rivet([x, y, z - 0.046], 0.016, jade);
    for (let j = 0; j < 6; j++) {
      const a = (j * tau) / 6;
      f.rivet([x + 0.034 * Math.cos(a), y + 0.034 * Math.sin(a), z - 0.046], 0.003, pale);
    }
    f.leaf([x, y - 0.018, z - 0.047], [x, y - 0.042, z - 0.053], [0.01, 0, 0], 0.003, gold);
  }
  f.shell(
    [
      [0.55, 0.12, 0.108],
      [0.571, 0.123, 0.109],
      [0.628, 0.089, 0.091],
      [0.641, 0.074, 0.069],
    ],
    silk,
  );
  f.edge([0.621, 0.093, 0.094], 0.006, red);
  f.edge([0.631, 0.085, 0.084], 0.0026, brass);
}
export function torso() {
  const f = new Forge();
  breast(f);
  scarf(f);
  return f.finish();
}

function scabbard() {
  const f = new Forge();
  f.shell(
    [
      [-0.025, 0.005, 0.005],
      [-0.012, 0.042, 0.027],
      [0.049, 0.045, 0.026],
      [0.207, 0.037, 0.022],
      [0.837, 0.032, 0.02],
      [0.945, 0.015, 0.012],
      [0.958, 0.002, 0.002],
    ],
    black,
    20,
  );
  for (let i = 0; i < 6; i++) {
    const y = i === 5 ? 0.896 : i < 3 ? 0.021 + i * 0.056 : 0.14 + (i - 2) * 0.358,
      w = i === 5 ? 0.031 : 0.045 - 0.009 * y;
    f.shell(
      [
        [y, w, 0.026],
        [y + 0.008, w + 0.004, 0.028],
        [y + 0.031, w, 0.026],
      ],
      brass,
      20,
    );
    f.edge([y + 0.012, w + 0.004, 0.028], 0.0027, gold, 0, tau, 22);
  }
  for (const s of [-1, 1]) {
    f.wire(
      [
        [s * 0.033, 0.066, 0.013],
        [s * 0.03, 0.219, 0.014],
        [s * 0.019, 0.81, 0.012],
      ],
      0.0028,
      gold,
    );
    f.wire(
      [
        [s * 0.033, 0.066, -0.013],
        [s * 0.03, 0.219, -0.014],
        [s * 0.019, 0.81, -0.012],
      ],
      0.0028,
      gold,
    );
  }
  return f.finish();
}
export function pelvis() {
  const f = new Forge();
  f.shell(
    [
      [-0.124, 0.094, 0.068],
      [-0.08, 0.153, 0.109],
      [0.01, 0.181, 0.121],
      [0.104, 0.137, 0.088],
    ],
    boot,
  );
  f.shell(
    [
      [-0.024, 0.17, 0.12],
      [-0.016, 0.185, 0.141],
      [0.012, 0.186, 0.146],
      [0.114, 0.168, 0.13],
      [0.125, 0.158, 0.115],
    ],
    hide,
    48,
  );
  for (const [y, w, d] of [
    [-0.012, 0.185, 0.141],
    [0.017, 0.185, 0.146],
    [0.087, 0.173, 0.134],
    [0.109, 0.169, 0.131],
  ] as const) {
    f.edge([y, w, d], 0.007, boot);
    for (let i = 0; i < 64; i++) {
      const a = (i * tau) / 64;
      f.edge([y, w + 0.006, d + 0.006], 0.00135, brass, a, a + 0.057, 2);
    }
  }
  for (let i = 0; i < 18; i++) {
    const a = (tau * i) / 18;
    if (i % 9 === 0) continue;
    const at = (r: number, d: number): Vec3 => [Math.sin(a) * r, 0.052, Math.cos(a) * d];
    if (i % 3 === 0) {
      f.ell(at(0.178, 0.139), [0.019, 0.068, 0.015], boot, [0, a, 0]);
      f.halo(at(0.192, 0.15), 0.016, 0.0037, brass, [Math.PI / 2, a, 0], 17);
    } else {
      f.rivet(at(0.183, 0.142), 0.009, black);
      f.rivet(at(0.19, 0.149), 0.005, pale);
    }
  }
  for (const sign of [1, -1]) {
    f.halo([0, 0.052, 0.154 * sign], 0.05, 0.008, gold);
    f.ell([0, 0.052, 0.154 * sign], [0.049, 0.048, 0.017], brass);
    f.leaf([0, -0.001, 0.17 * sign], [0, 0.114, 0.17 * sign], [0.033, 0, 0], 0.009, gold);
    f.rivet([0, 0.057, 0.183 * sign], 0.017, jade);
    for (let i = 0; i < 12; i++)
      f.rivet(
        [0.04 * Math.sin((tau * i) / 12), 0.052 + 0.041 * Math.cos((tau * i) / 12), 0.17 * sign],
        0.0037,
        pale,
      );
  }
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = sign * (0.031 + j * 0.029);
      f.leaf(
        [x, 0.021, 0.134],
        [x * 1.69, -0.173 + j * 0.014, 0.157 - j * 0.012],
        [0.034, 0, 0],
        0.007,
        j === 0 ? red : bronze,
        [0, 0, 0.024],
      );
      f.trace(
        curve(
          [x, 0.009, 0.151],
          [x * 1.42, -0.096, 0.19 - j * 0.003],
          [x * 1.69, -0.173 + j * 0.014, 0.157 - j * 0.012],
        ),
        0.0023,
        gold,
        12,
      );
    }
  }
  f.leaf([0, 0.028, 0.141], [0, -0.204, 0.164], [0.044, 0, 0], 0.016, silk, [0, 0, 0.021]);
  f.leaf([0, -0.056, 0.185], [0, -0.164, 0.179], [0.019, 0, 0], 0.006, gold, [0, 0, 0.007]);
  f.add(scabbard(), [0.201, 0.072, 0.207], [-2.399, 0.0, 0.087]);
  return f.finish();
}
