import {
  type MeshPart,
  merge,
  sphere,
  surface,
  transform,
  tube,
  type Vec3,
} from "@crystal/geometry";

export const arm = 0.416;
const { cos, sin, PI } = Math;
const pearl: Vec3 = [0.857, 0.701, 0.627],
  cream: Vec3 = [0.912, 0.786, 0.713],
  pink: Vec3 = [0.889, 0.447, 0.369];
const salmon: Vec3 = [0.84, 0.143, 0.093],
  vermilion: Vec3 = [0.691, 0.048, 0.043],
  leg: Vec3 = [0.642, 0.168, 0.148];
const ink: Vec3 = [0.012, 0.008, 0.011],
  black: Vec3 = [0.023, 0.021, 0.031],
  gold: Vec3 = [0.947, 0.654, 0.163];
const origin: Vec3 = [0, 0, 0];

function contour(rings: number[][], sides: number, color: Vec3) {
  return surface(
    sides,
    rings.length - 1,
    (u, v) => {
      const [z, y, rx, ry] = rings[Math.round(v * (rings.length - 1))];
      const a = u * PI * 2;
      return [rx * cos(a), y + ry * sin(a), z];
    },
    color,
  );
}

function globe(fine: boolean) {
  const mesh = sphere(1, fine ? 11 : 7, fine ? 7 : 4);
  return (at: Vec3, size: Vec3, color: Vec3, roll = 0): MeshPart => ({
    mesh,
    model: transform(at, [roll, 0, 0], size),
    color,
  });
}

function bill(fine: boolean) {
  const line = [
    [0.051, 0.008, 0.036, 0.033, 0.12],
    [0.079, 0.003, 0.033, 0.03, 0.14],
    [0.113, -0.005, 0.031, 0.026, 0.32],
    [0.129, -0.013, 0.032, 0.027, 0.65],
    [0.144, -0.033, 0.032, 0.026, 1.026],
    [0.154, -0.06, 0.028, 0.023, 1.199],
    [0.164, -0.087, 0.021, 0.019, 1.29],
    [0.168, -0.106, 0.014, 0.012, 1.4],
    [0.17, -0.119, 0.008, 0.007, 1.52],
    [0.17, -0.124, 0, 0, 1.57],
  ];
  return surface(
    fine ? 16 : 7,
    line.length - 1,
    (u, v) => {
      const [z, y, w, h, tilt] = line[Math.round(v * (line.length - 1))];
      const a = u * PI * 2,
        d = sin(a) * h;
      return [w * cos(a), y + d * cos(tilt), z + d * sin(tilt)];
    },
    (u, v) => {
      const lips = Math.abs(sin(u * PI * 2) + 0.13) < 0.21;
      if (v > 0.44 || lips) return ink;
      if (v > 0.331) return [0.281, 0.092, 0.062];
      return [0.833, 0.482, 0.397];
    },
  );
}

function skull(fine: boolean) {
  const dot = globe(fine);
  const dome = surface(
    fine ? 22 : 9,
    fine ? 14 : 6,
    (u, v) => {
      const a = u * PI * 2;
      const r = v === 1 ? 0 : sin(v * PI);
      return [0.062 * r * cos(a), 0.004 + 0.058 * r * sin(a), -0.064 + 0.156 * v];
    },
    (u, v) => {
      const mask = 0.5 + 0.5 * cos(2 * u * PI - 0.167);
      const pale = v > 0.537 && Math.abs(sin(u * 2 * PI)) < 0.526;
      return pale ? cream : [0.879, 0.396 + 0.129 * mask, 0.344 + 0.091 * mask];
    },
  );
  const parts: MeshPart[] = [{ mesh: dome }, { mesh: bill(fine) }];
  for (const side of [-1, 1]) {
    parts.push(dot([side * 0.0543, 0.014, 0.036], [0.0061, 0.0095, 0.0098], ink));
    if (!fine) continue;
    parts.push(dot([side * 0.0582, 0.014, 0.036], [0.0037, 0.0067, 0.0068], gold));
    parts.push(dot([side * 0.061, 0.014, 0.036], [0.0017, 0.0033, 0.0033], black));
    parts.push(dot([side * 0.062, 0.0157, 0.0374], [0.0008, 0.00091, 0.00091], cream));
    parts.push({
      mesh: tube(
        [
          [side * 0.031, -0.004, 0.078],
          [side * 0.032, -0.009, 0.112],
          [side * 0.032, -0.018, 0.13],
        ],
        0.0014,
        4,
      ),
      color: black,
    });
  }
  return merge(parts);
}

function tuck(t: number, a: number, s: number, d = 0): Vec3 {
  const breadth = Math.max(0, sin(PI * t)) ** 0.616;
  const x = 0.081 - 0.026 * t + (0.126 * breadth + d) * cos(a);
  const y = 0.042 + 0.029 * t + (0.117 * breadth + d) * sin(a);
  return [s * x, y, 0.152 - 0.613 * t];
}

function pigment(t: number, tilt: number): Vec3 {
  if (t > 0.694 + 0.061 * sin(tilt)) return black;
  if (t > 0.547 + 0.109 * sin(tilt)) return pink;
  return cream;
}

function mantle(s: number, fine: boolean) {
  return surface(
    fine ? 21 : 9,
    fine ? 21 : 8,
    (u, t) => tuck(t, u * PI * 2, s),
    (u, t) => pigment(t, u * PI * 2),
  );
}

function covert(side: number, j: number, layer: number) {
  const angle = -1.089 + 0.179 * j + 0.107 * (layer % 2);
  const start = 0.104 + 0.186 * layer;
  const length = 0.362 + 0.031 * sin(3 * j + 2 * layer) - 0.042 * sin(angle);
  return surface(
    3,
    7,
    (u, v) => {
      const t = start + length * v;
      const edge = 1 - v ** 6;
      const a = angle + 0.168 * v - 0.079 * sin(v * PI) + (u - 0.5) * 0.283 * edge;
      const lift = 0.0039 + 0.0027 * sin(PI * u) - 0.027 * (1 - v) ** 4 + 0.0017 * cos(j * 16);
      return tuck(t, a, side, lift);
    },
    (_u, v) => {
      const t = start + length * v;
      const [r, g, b] = pigment(t, angle);
      const value = 0.859 + 0.074 * cos(j * 2.37 + layer) + 0.115 * v;
      return [r * value, g * value, b * value];
    },
  );
}

function breast(fine: boolean, open = false) {
  const n = fine ? 27 : 9;
  const parts: MeshPart[] = [
    {
      mesh: contour(
        [
          [-0.413, 0.038, 0, 0],
          [-0.354, 0.036, 0.05, 0.037],
          [-0.267, 0.028, 0.101, 0.079],
          [-0.141, 0.013, 0.159, 0.133],
          [-0.016, 0.005, 0.167, 0.164],
          [0.102, 0.004, 0.153, 0.154],
          [0.193, 0.022, 0.121, 0.119],
          [0.246, 0.038, 0.078, 0.081],
          [0.296, 0.041, 0, 0],
        ],
        n,
        pearl,
      ),
    },
  ];
  if (open) return merge(parts);
  for (const side of [-1, 1]) {
    parts.push({ mesh: mantle(side, fine) });
    if (fine)
      for (let layer = 0; layer < 3; layer++)
        for (let j = 0; j < 13; j++) parts.push({ mesh: covert(side, j, layer) });
  }
  return merge(parts);
}

function shin(fine: boolean, lower: boolean, airborne = false) {
  const color = lower ? leg : ([0.742, 0.276, 0.227] as Vec3);
  const length = lower ? 0.381 : 0.366;
  const dot = globe(fine);
  const parts: MeshPart[] = [
    { mesh: tube([origin, [0, -length, 0]], lower ? 0.0084 : 0.0113, fine ? 8 : 4), color },
  ];
  parts.push(dot([0, -length, 0], [0.014, 0.017, 0.018], leg));
  if (!lower) {
    parts.push(dot([0, -0.041, 0], [0.029, 0.08, 0.035], pink));
  } else
    for (const s of [-1, 0, 1]) {
      const tip: Vec3 = airborne
        ? [0.022 * s, -length - 0.104 + 0.015 * s * s, 0.017]
        : [0.045 * s, -length - 0.005, 0.106 - 0.024 * s * s];
      parts.push({ mesh: tube([[0, -length, 0], tip], 0.0054, fine ? 6 : 3), color: leg });
    }
  return merge(parts);
}

function vertebra(fine: boolean) {
  return surface(
    fine ? 11 : 5,
    4,
    (u, v) => {
      const a = u * 2 * PI,
        r = v === 0 || v === 1 ? 0 : v === 0.5 ? 1 : 0.932;
      const h = [-0.173, 0.021, 0.51, 0.981, 1.174][Math.round(v * 4)];
      return [r * cos(a), h, -r * sin(a)];
    },
    pink,
  );
}

function camber(e: number, t: number) {
  const sweep = 0.097 + 0.064 * sin(PI * e * 1.52) - 0.141 * e * e * e;
  const chord = 0.227 + 0.081 * sin(PI * e * 1.34) - 0.085 * e * e * e;
  return { z: sweep - t * chord, y: 0.031 * sin(t * PI) - 0.018 * t * t };
}

function wing(fine: boolean, s: number, hand: boolean) {
  const parts: MeshPart[] = [];
  const n = hand ? 11 : 12;
  const skin = surface(
    fine ? 17 : 6,
    fine ? 8 : 4,
    (u, v) => {
      const x = (hand ? 0.551 : arm + 0.063) * u - 0.034;
      const e = x + (hand ? arm : 0);
      const t = 0.5 - 0.5 * cos(v * 2 * PI);
      const { y, z } = camber(e, t);
      return [s * x, y + 0.026 * sin(v * 2 * PI) * (1 - 0.47 * e), z];
    },
    (u, v) => {
      const t = 0.5 - 0.5 * cos(v * 2 * PI);
      const x = u * (hand ? 0.551 : arm) + (hand ? arm : 0);
      if (t > 0.71 && x > 0.817) return ink;
      if (t > 0.394) return vermilion;
      return t < 0.24 && x < 0.25 ? pink : salmon;
    },
  );
  parts.push({ mesh: skin });
  for (let j = 0; j < n; j++) {
    const t = j / (n - 1);
    const root = (hand ? 0.449 : arm) * t;
    const span = hand ? 0.046 + 0.201 * t : 0.056 + 0.039 * t;
    const end = hand ? -0.279 + 0.045 * t - 0.092 * sin(t * PI) : -0.299 - 0.091 * sin(t * PI);
    const width = (fine ? 0.041 : 0.046) * (hand ? 1.07 : 1);
    const feather = surface(
      fine ? 3 : 1,
      fine ? 5 : 2,
      (u, v) => {
        const out = (u * 2 - 1) * width * (1 - 0.947 * v ** 6);
        const x = root + span * v + out;
        const rib = camber(x + (hand ? arm : 0), 0.636 + 0.364 * Math.min(1, 2.5 * v));
        const tip = Math.max(0, (v - 0.4) / 0.6);
        const y = rib.y + (0.0039 * (j % 2) + 0.006 * sin(u * PI)) * tip - 0.051 * tip * tip;
        const z = rib.z + (end + out * (hand ? 0.61 : 0.247) - rib.z) * tip;
        return [s * x, y, z];
      },
      hand || j > 1 ? (j % 3 ? ink : black) : vermilion,
    );
    parts.push({ mesh: feather });
  }
  return merge(parts);
}

export function flamingo(fine: boolean) {
  return [
    breast(fine),
    skull(fine),
    vertebra(fine),
    shin(fine, false),
    shin(fine, true),
    wing(fine, -1, false),
    wing(fine, 1, false),
    wing(fine, -1, true),
    wing(fine, 1, true),
    breast(fine, true),
    shin(fine, true, true),
  ];
}
