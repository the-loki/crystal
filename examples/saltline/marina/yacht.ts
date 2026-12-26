import { gunwale, hull, flagshipHull as hullShape, rail } from "./hull.ts";
import {
  blue,
  type Color,
  chrome,
  glass,
  gold,
  Model,
  milk,
  mix,
  orange,
  path,
  seal,
  snow,
  type Vec3,
  wood,
} from "./model.ts";

function portholes(m: Model) {
  for (const side of [-1, 1]) {
    const band = (u: number, v: number): Vec3 => {
      const t = mix(0.117, 0.839, u) + 0.012 * v;
      const [x, y, z] = gunwale(hullShape, t, side);
      const arc = 0.46 + 0.54 * Math.sin(Math.PI * u) ** 0.64;
      return [
        x * (0.991 + 0.014 * v),
        0.58 * y + 0.587 * (v - 0.5) * arc + 0.21 * u * u,
        z - 0.114 * u ** 4,
      ];
    };
    m.skin("glass", glass, 38, 3, band);
    m.line(
      "enamel",
      gold,
      path(38, (u) => band(u, 0)),
      0.037,
    );
    for (let i = 0; i < 13; i++) {
      const u = 0.027 + (0.946 * i) / 12;
      m.line("enamel", milk, [band(u, 0), band(u, 1)], 0.081);
    }
    for (let i = 0; i < 7; i++) {
      const [x, y, z] = gunwale(hullShape, 0.061 + 0.126 * i, side);
      m.oval("metal", chrome, [x, y - 0.292, z], [0.054, 0.104, 0.277]);
      m.oval("rubber", seal, [x + side * 0.036, y - 0.292, z], [0.04, 0.068, 0.196]);
    }
  }
}

function bridge(
  m: Model,
  y: number,
  w: number,
  start: number,
  end: number,
  h: number,
  detail: boolean,
) {
  const length = end - start,
    z = (start + end) / 2;
  m.block("enamel", milk, [0, y, z], [2 * w + 0.23, 0.473, length + 0.87], 0.215);
  m.block("enamel", blue, [0, y - 0.186, z], [2 * w + 0.255, 0.129, length + 0.893], 0.059);
  const pane = (u: number, t: number, side: number): Vec3 => {
    const inset = 0.538 * t;
    const px = (w - 0.175 - inset) * (1 - 0.143 * u ** 6 - 0.077 * (1 - u) ** 7);
    const pz = mix(start + 0.788 * t, end - 2.288 * t, u);
    return [px * side, y + 0.231 + t * h, pz];
  };
  for (const side of [-1, 1]) {
    m.skin("glass", glass, 23, 4, (u, v) => pane(mix(v * 0.206, 1, u), v, side));
    m.skin("enamel", milk, 20, 2, (u, v) => pane(u * v * 0.206, v, side));
    for (const t of [0, 1]) {
      m.skin("glass", glass, 8, 5, (u, v) => {
        const [x, py, z] = pane(t, v, side);
        return [x * u, py, z + (t ? 0.785 : -0.132) * (1 - u * u)];
      });
      m.line(
        "enamel",
        snow,
        path(5, (v) => pane(t, v, side)),
        0.156,
      );
    }
    if (!detail) continue;
    for (let i = 0; i < 10; i++) {
      const u = (i + 0.5) / 10;
      m.line("metal", chrome, [pane(u, 0, side), pane(mix(0.206, 1, u), 1, side)], 0.042);
    }
    for (const v of [0.031, 0.98])
      m.line(
        "enamel",
        milk,
        path(18, (u) => pane(u, v, side)),
        0.091,
      );
    m.line("enamel", milk, [pane(0.207, 0, side), pane(0.316, 1, side)], 0.17);
  }
  m.block(
    "enamel",
    snow,
    [0, y + h + 0.366, z - 0.644],
    [w * 2 - 0.234, 0.384, length - 0.681],
    0.185,
  );
}

function lounge(m: Model, x: number, y: number, z: number, seat: Color) {
  m.block("plank", wood, [x, y, z], [1.257, 0.24, 2.42], 0.11);
  m.block("canvas", seat, [x, y + 0.159, z], [1.21, 0.198, 1.482], 0.086);
  m.block("canvas", seat, [x, y + 0.362, z - 1], [1.21, 0.212, 0.91], 0.088, [0.529, 0, 0]);
  m.block("canvas", snow, [x, y + 0.607, z - 1.067], [1.14, 0.207, 0.266], 0.096, [0.529, 0, 0]);
}

function stern(m: Model) {
  const z = -20.312;
  m.block("enamel", milk, [0, 0.73, z - 1.113], [7.72, 0.51, 2.931], 0.205);
  m.block("plank", wood, [0, 1.008, z - 1.106], [7.616, 0.128, 2.812], 0.045);
  for (const side of [-1, 1]) {
    m.line(
      "enamel",
      milk,
      [
        [3.671 * side, 1.119, z - 2.324],
        [3.67 * side, 3.122, z + 0.061],
        [3.663 * side, 3.2, z + 2.9],
      ],
      0.29,
    );
    m.line(
      "metal",
      chrome,
      [
        [3.635 * side, 1.668, z - 2.268],
        [3.648 * side, 3.625, z + 0.017],
        [3.65 * side, 3.81, z + 2.468],
      ],
      0.052,
    );
    for (let i = 0; i < 8; i++)
      m.block(
        "plank",
        wood,
        [side * 2.62, 1.071 + 0.221 * i, z - 1.166 + i * 0.239],
        [1.339, 0.228, 0.365],
      );
    lounge(m, side * 2.01, 3.009, -17.352, milk);
  }
  m.block("glass", glass, [0, 1.977, z - 0.831], [3.68, 1.628, 0.338], 0.157);
  m.block("enamel", snow, [0, 2.798, z - 0.881], [3.776, 0.261, 0.486], 0.114);
  m.block("light", gold, [0, 2.63, z - 1.057], [2.779, 0.082, 0.056]);
}

function upperDeck(m: Model) {
  m.block("plank", wood, [0, 8.51, 2.44], [4.867, 0.143, 6.22], 0.065);
  m.block("enamel", milk, [0, 8.744, 5.33], [4.57, 0.439, 0.573], 0.19);
  for (const s of [-1, 1]) {
    lounge(m, 1.089 * s, 8.733, 2.569, blue);
    m.line(
      "glass",
      glass,
      [
        [2.29 * s, 8.79, 0.811],
        [2.29 * s, 8.992, 4.974],
        [2.12 * s, 8.983, 5.287],
        [0, 8.976, 5.387],
      ],
      0.108,
    );
    m.line(
      "metal",
      chrome,
      [
        [2.76 * s, 8.425, -8.852],
        [2.76 * s, 9.121, -8.852],
        [2.76 * s, 9.121, -3.056],
      ],
      0.05,
    );
    for (let i = 0; i < 6; i++)
      m.column("metal", chrome, [2.761 * s, 8.758, -8.884 + i * 1.161], 0.748, 0.042, 6);
  }
  m.block("enamel", blue, [0, 8.522, -6.51], [4.753, 0.246, 3.59], 0.117);
  for (let i = 0; i < 7; i++)
    m.block("metal", chrome, [0, 8.655, -8.028 + i * 0.507], [4.518, 0.049, 0.061]);
  m.block("metal", chrome, [0, 9.125, -8.857], [5.542, 0.103, 0.104]);
}

function emblem(m: Model) {
  for (const sign of [-1, 1]) {
    const top = gunwale(hullShape, 0.876, sign);
    const lower = gunwale(hullShape, 0.122, sign);
    m.oval("metal", chrome, [top[0], top[1] - 0.619, top[2]], [0.152, 0.344, 0.606]);
    m.oval("rubber", seal, [top[0] + 0.053 * sign, top[1] - 0.619, top[2]], [0.143, 0.201, 0.424]);
    for (let k = 0; k < 3; k++) {
      const z = lower[2] - 2.327 + k * 0.397;
      const x = gunwale(hullShape, (z + 21) / 42, sign)[0];
      m.line(
        "enamel",
        k === 0 ? orange : milk,
        [
          [x, 1.054, z],
          [x + 0.051 * sign, 2.121, z + 0.302],
        ],
        0.076,
      );
    }
  }
}

function antenna(m: Model) {
  for (const s of [-1, 1]) {
    m.line(
      "enamel",
      milk,
      [
        [2.342 * s, 8.37, -4.43],
        [1.513 * s, 10.755, -2.5],
        [0.722 * s, 11.327, -2.044],
      ],
      0.318,
      9,
    );
    m.column("metal", chrome, [s * 1.537, 10.258, -3.847], 1.861, 0.087);
    m.oval("enamel", milk, [s * 1.537, 11.057, -3.847], [0.496, 0.521, 0.496]);
    m.line(
      "metal",
      chrome,
      [
        [s * 0.496, 11.147, -2.013],
        [s * 0.769, 14.813, -2.144],
      ],
      0.034,
    );
  }
  m.block("enamel", blue, [0, 11.216, -2.184], [3.462, 0.266, 2.03], 0.116);
  m.column("enamel", milk, [0, 12.527, -2.228], 2.677, 0.199, 10, 0.085);
  m.block("metal", chrome, [0, 12.464, -2.166], [2.624, 0.108, 0.386]);
  m.oval("light", orange, [0, 13.852, -2.228], [0.119, 0.133, 0.119]);
  m.skin("canvas", orange, 14, 3, (u, v) => [
    u * 0.714 + 0.175 * Math.sin(7 * u),
    13.598 - 0.723 * v - 0.16 * u,
    -2.23 - u * 1.69,
  ]);
}

export function yacht(detail: boolean) {
  const m = new Model();
  hull(m, hullShape, [0.136, 0.218, 0.279], detail ? 56 : 20);
  bridge(m, 3.256, 3.6, -13.713, 10.796, 2.125, detail);
  bridge(m, 5.958, 2.945, -9.37, 7.684, 1.981, detail);
  m.block("plank", wood, [0, 6.007, -11.167], [6.232, 0.235, 3.873], 0.096);
  m.block("enamel", snow, [0, 8.224, -1.46], [6.103, 0.464, 17.398], 0.222);
  antenna(m);
  if (detail) {
    portholes(m);
    upperDeck(m);
    emblem(m);
    rail(m, hullShape, 0.023, 0.981, 23, 0.982, 0.04);
    stern(m);
    for (const s of [-1, 1]) {
      lounge(m, 1.518 * s, 6.324, -11.04, orange);
      lounge(m, 1.457 * s, 3.395, 13.463, blue);
      m.oval("metal", chrome, [2.868 * s, 7.115, 5.466], [0.232, 0.162, 0.353]);
      m.oval(
        "light",
        s > 0 ? orange : [0.079, 0.971, 0.47],
        [3.035 * s, 7.212, 5.448],
        [0.111, 0.108, 0.179],
      );
    }
  }
  return m.mesh();
}
