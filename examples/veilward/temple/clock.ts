import { type Color, lathe, transform, type Vec3 } from "@crystal/geometry";
import type { Site, Update } from "./kit.ts";
import {
  alloy,
  amber,
  ash,
  basanite,
  copper,
  dark,
  diamond,
  flame,
  Mason,
  oldGold,
  patina,
  plate,
  runic,
  tau,
  zero,
} from "./masonry.ts";

const face: Vec3 = [Math.PI / 2, 0, 0];
export const dialCenter: Vec3 = [0, 17.7, 86];
const brass: Color = [0.536, 0.281, 0.083, 0.8];

function hoop(f: Mason, r: number, w: number, d: number, z: number, color: Color) {
  const h = r + w * 0.5,
    l = r - w * 0.5;
  const b = Math.min(w * 0.194, d * 0.33);
  f.add(
    lathe(
      [
        [l, z - d],
        [h, z - d],
        [h, z - b],
        [h - b, z],
        [l + b, z],
        [l, z - b],
        [l, z - d],
      ],
      112,
      color,
    ),
    zero,
    face,
  );
}
function glyph(f: Mason, y: number, z: number, n: number) {
  const edge = n % 3 === 1 ? runic : amber;
  for (const s of [1, -1]) {
    const x = s * (n % 5 === 0 ? 0.391 : 0.242);
    f.wire(
      [
        [s * 0.39, y + 0.45, z],
        [s * 0.39, y + 0.214, z],
        [s * 0.188, y + 0.073, z],
        [x, y - 0.242, z],
        [s * 0.062, y - 0.476, z],
      ],
      0.036,
      edge,
      5,
    );
    if (n % 3 === 2)
      f.wire(
        [
          [s * 0.56, y + 0.214, z],
          [s * 0.47, y + 0.041, z],
        ],
        0.046,
        edge,
        5,
      );
  }
  diamond(f, [0, y + 0.115, z], 0.149, 0.334, edge, brass);
}
function rim() {
  const f = new Mason();
  hoop(f, 14.146, 2.166, 1.73, 0.56, patina);
  hoop(f, 15.36, 0.526, 1.324, 0.63, copper);
  hoop(f, 12.97, 0.413, 1.165, 0.58, brass);
  for (const [r, w, z, finish] of [
    [15.72, 0.138, 0.579, dark],
    [15.96, 0.079, 0.542, brass],
    [14.962, 0.117, 0.646, alloy],
    [14.873, 0.044, 0.68, amber],
    [13.217, 0.078, 0.593, brass],
    [12.647, 0.071, 0.35, flame],
    [12.497, 0.096, 0.37, dark],
  ] as const) {
    f.halo([0, 0, z], r, w, finish, face, 128);
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    const tile = new Mason();
    plate(
      tile,
      [
        [-0.826, 13.412],
        [-0.829, 14.493],
        [-0.208, 14.836],
        [0.79, 14.582],
        [0.814, 13.472],
        [0.32, 13.213],
      ],
      0.796,
      0.298,
      i % 4 === 0 ? alloy : basanite,
      brass,
      0.105,
    );
    glyph(tile, 14.047, 0.845, i);
    for (const s of [-1, 1])
      tile.drum([s * 0.661, 14.36, 0.82], 0.069, 0.167, oldGold, 0.054, 6, face);
    if (i % 2 === 0) {
      const high = i % 6 === 0 ? 19.63 : 17.024;
      plate(
        tile,
        [
          [-0.778, 14.822],
          [0, high],
          [0.787, 14.822],
          [0, 13.817],
        ],
        0.265,
        1.42,
        dark,
        copper,
      );
      plate(
        tile,
        [
          [-0.406, 15.78],
          [0, high - 0.241],
          [0.406, 15.78],
          [0, 15.019],
        ],
        0.785,
        0.79,
        patina,
        oldGold,
      );
      diamond(tile, [0, 16.067, 0.892], 0.223, 0.589, i % 6 === 0 ? flame : amber, oldGold);
      if (i % 6 === 0) {
        for (const s of [-1, 1]) {
          tile.wire(
            [
              [s * 1.076, 14.89, 0.295],
              [s * 1.413, 16.91, 0.259],
              [s * 0.589, 18.125, 0.277],
            ],
            (t) => 0.196 * (1 - t) + 0.046,
            oldGold,
            7,
          );
          tile.block([s * 1.145, 16.133, 0.726], [0.121, 2.271, 0.116], amber, 0, [
            0,
            0,
            -s * 0.14,
          ]);
        }
      }
    }
    f.add(tile.finish(), zero, [0, 0, a]);
  }
  return f.finish();
}

function gear() {
  const f = new Mason();
  hoop(f, 11.498, 1.216, 0.714, 0.177, alloy);
  hoop(f, 10.67, 0.217, 0.681, 0.115, brass);
  f.halo([0, 0, 0.191], 11.73, 0.077, amber, face, 116);
  f.halo([0, 0, 0.166], 10.432, 0.061, oldGold, face, 103);
  const key = new Mason();
  key.block([0, 12.204, -0.135], [0.497, 0.623, 0.686], alloy, 0.041);
  key.block([0, 11.328, 0.225], [0.239, 0.558, 0.132], dark);
  key.block([0, 11.334, 0.283], [0.081, 0.384, 0.083], flame);
  const tooth = key.finish();
  for (let i = 0; i < 72; i++) f.add(tooth, zero, [0, 0, (i * tau) / 72]);
  const spoke = new Mason();
  for (const s of [-1, 1]) {
    plate(
      spoke,
      [
        [s * 0.097, 3.532],
        [s * 0.152, 10.703],
        [s * 1.761, 9.792],
        [s * 0.937, 7.282],
      ],
      0.019,
      0.751,
      patina,
      brass,
    );
    plate(
      spoke,
      [
        [s * 0.283, 5.582],
        [s * 0.34, 10.188],
        [s * 1.016, 9.691],
      ],
      0.087,
      0.15,
      dark,
      copper,
    );
    spoke.wire(
      [
        [s * 0.68, 7.518, 0.11],
        [s * 1.39, 9.57, 0.13],
        [s * 2.84, 10.33, 0.116],
      ],
      0.07,
      oldGold,
    );
    spoke.wire(
      [
        [s * 0.376, 7.838, 0.089],
        [s * 0.544, 9.152, 0.153],
      ],
      0.059,
      runic,
    );
  }
  diamond(spoke, [0, 9.031, 0.183], 0.622, 1.862, dark, brass);
  diamond(spoke, [0, 9.037, 0.253], 0.327, 0.986, amber, copper);
  const ray = spoke.finish();
  for (let j = 0; j < 8; j++) f.add(ray, zero, [0, 0, (j * tau) / 8]);
  return f.finish();
}

function sun() {
  const f = new Mason();
  hoop(f, 4.793, 1.578, 1.54, 0.802, alloy);
  hoop(f, 3.527, 0.817, 1.297, 1.02, patina);
  hoop(f, 2.848, 0.267, 1.946, 1.115, brass);
  f.halo([0, 0, 0.87], 5.728, 0.19, brass, face, 82);
  f.halo([0, 0, 0.75], 5.921, 0.051, amber, face, 93);
  f.halo([0, 0, 1.038], 3.978, 0.122, flame, face, 84);
  f.halo([0, 0, 1.121], 3.188, 0.146, dark, face, 84);
  f.halo([0, 0, 1.613], 2.717, 0.058, runic, face, 72);
  f.ell([0, 0, 0.61], [2.924, 2.924, 0.916], dark, zero, 31);
  f.ell([0, 0, 1.247], [1.987, 1.987, 0.647], amber, zero, 33);
  diamond(f, [0, 0, 1.981], 1.283, 3.618, patina, brass);
  diamond(f, [0, 0, 2.084], 0.887, 2.387, flame, amber);
  diamond(f, [0, 0, 2.213], 0.44, 1.303, runic, oldGold);
  for (let i = 0; i < 20; i++) {
    const a = (tau * i) / 20;
    const fletch = new Mason();
    plate(
      fletch,
      [
        [0, 3.964],
        [0.559, 5.041],
        [0.111, 5.662],
        [-0.477, 4.851],
      ],
      1.067,
      0.737,
      i % 2 ? dark : ash,
      copper,
      0.16,
    );
    diamond(fletch, [0, 4.936, 1.14], 0.16, 0.507, i % 2 ? oldGold : amber, brass);
    f.add(fletch.finish(), zero, [0, 0, a]);
  }
  return f.finish();
}

// The tilt and translation are constant. Apply only the new world-Z rotation.
function turn(model: Float32Array, angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const tiltCos = -model[10],
    tiltSin = -model[6];
  model[0] = -c;
  model[1] = -s;
  model[4] = -s * tiltCos;
  model[5] = c * tiltCos;
  model[8] = s * tiltSin;
  model[9] = -c * tiltSin;
}
export function clock(site: Site): Update {
  const place = (roll: number) => transform(dialCenter, [0, Math.PI, roll]);
  const outer = site.add("bronze", rim(), [place(0)]);
  const moving = site.add("bronze", gear(), [place(0)]);
  const eye = site.add("bronze", sun(), [place(0)]);
  const ring = new Mason();
  ring.halo([0, 0, 0], 7.315, 0.159, brass, face, 91);
  ring.halo([0, 0, 0.156], 7.266, 0.046, runic, face, 91);
  ring.halo([0, 0, 0.22], 7.71, 0.059, copper, face, 91);
  const tilted = () => transform(dialCenter, [0.681, Math.PI, 0]);
  const orbit = site.add("bronze", ring.finish(), [tilted(), tilted()]);
  const parts = [outer, eye, moving, orbit];
  let last = NaN,
    open = NaN;
  return (_eye, t, storm = 0) => {
    if (last === t && open === storm) return;
    if (open !== storm) {
      open = storm;
      turn(eye.instances[0].model, Math.PI * 0.5 * storm);
      for (const row of parts) {
        for (const instance of row.instances) instance.parameter = storm;
      }
      eye.revision++;
      outer.revision++;
    }
    last = t;
    turn(moving.instances[0].model, -t * 0.039 - storm * Math.PI * 0.75);
    moving.revision++;
    for (let i = 0; i < 2; i++)
      turn(orbit.instances[i].model, (i * Math.PI) / 2 + t * 0.184 + storm * Math.PI);
    orbit.revision++;
  };
}
