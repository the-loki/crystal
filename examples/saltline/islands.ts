import { surface, transform, type Vec3 } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { SetBuilder } from "./build.ts";

type Island = { x: number; z: number; rx: number; rz: number; height: number; seed: number };
export const headland: Island = { x: -448, z: 915, rx: 56, rz: 83, height: 21, seed: 43 };

export function smooth(a: number, b: number, x: number) {
  const f = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
}
export function sampleHash(x: number, y: number, seed: number) {
  let n = Math.imul(x, 0x41c64e6d) ^ Math.imul(y, 0x27d4eb2d) ^ Math.imul(seed, 0x15a4e35);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}
export function soil(x: number, z: number, seed = 7) {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const fx = smooth(0, 1, x - ix),
    fz = smooth(0, 1, z - iz);
  const a = sampleHash(ix, iz, seed) * (1 - fx) + sampleHash(ix + 1, iz, seed) * fx;
  const b = sampleHash(ix, iz + 1, seed) * (1 - fx) + sampleHash(ix + 1, iz + 1, seed) * fx;
  return a * (1 - fz) + b * fz;
}
export function ridge(x: number, z: number, seed = 7) {
  let k = 0,
    weight = 0.58;
  for (let i = 0; i < 6; i++) {
    k += weight * (1 - Math.abs(soil(x, z, seed) * 2 - 1));
    const t = x;
    x = x * 1.775 + z * 1.02 + 12.55;
    z = z * 1.775 - t * 1.02;
    weight *= 0.49;
  }
  return k;
}

export const islets: Island[] = [
  headland,
  ...[
    [-462, 302, 77, 142, 62],
    [-740, 544, 135, 122, 89],
    [-1100, 70, 370, 740, 238],
    [-393, 872, 21, 32, 10],
    [-498, 965, 42, 31, 15],
    [-535, 978, 34, 19, 8],
    [-582, 1243, 75, 108, 35],
    [-500, 1755, 75, 150, 32],
    [-834, 1775, 130, 103, 72],
    [-1043, 1011, 182, 450, 153],
    [-1470, 1316, 440, 970, 355],
    [-461, 2164, 274, 146, 67],
    [-690, 2394, 407, 223, 160],
    [-165, 2386, 455, 312, 189],
    [183, 2166, 336, 267, 138],
    [520, 2484, 420, 434, 238],
    [935, 2265, 552, 720, 248],
    [836, 1270, 559, 850, 368],
    [761, 194, 414, 699, 330],
    [344, -670, 542, 552, 342],
    [-367, -727, 597, 356, 144],
    [-1379, -484, 514, 411, 201],
    [-930, 2733, 769, 492, 365],
    [-1550, 2720, 674, 695, 496],
    [-2118, 1972, 462, 990, 392],
  ].map(([x, z, rx, rz, height], i) => ({ x, z, rx, rz, height, seed: i + 88 })),
];

const shore = [
  [-200, -95],
  [0, -72],
  [140, -63],
  [260, -27],
  [340, -16],
  [420, -38],
  [481, 120],
  [680, 60],
  [770, -239],
  [855, -305],
  [935, -316],
  [1000, -302],
  [1090, -261],
  [1200, -207],
  [1320, -228],
  [1440, -244],
  [1530, -237],
  [1630, -241],
  [1750, -285],
  [1910, -350],
  [2190, -426],
];
export function bayShore(z: number) {
  const i = shore.findIndex(([depth]) => depth >= z);
  if (i <= 0) return shore[i === 0 ? 0 : shore.length - 1][1];
  const [a, x] = shore[i - 1],
    [b, y] = shore[i];
  return x + (y - x) * smooth(a, b, z);
}

export function islandElevation(island: Island, x: number, z: number) {
  const { rx, rz, seed, height } = island;
  const u = (x - island.x) / rx,
    v = (z - island.z) / rz;
  const reach = Math.hypot(u, v);
  if (reach >= 1.23) return -4;
  const detail = ridge(u * 3.7, v * 3.7, seed);
  const cut = soil(u * 4 + 4, v * 5, seed + 9);
  const radius = reach + (detail - 0.61) * 0.31 + (cut - 0.5) * 0.12;
  const shape = Math.max(0, 1 - radius * radius) ** 0.59;
  const weather = height * (height > 120 ? 0.79 : 1) * (0.41 + detail * 0.6 + cut * 0.24);
  const y = shape * weather - 2.8;
  if (island === headland)
    return y + (height - y) * (1 - smooth(10, 22, Math.hypot(x - island.x, z - island.z)));
  return y;
}

const segments = 112,
  side = segments + 1,
  tileBytes = side * side;

export function reliefTiles(bytes: Uint8Array) {
  const mountains = islets.filter((land) => land.height > 130);
  if (bytes.length !== mountains.length * tileBytes) throw RangeError("Incorrect ridge atlas size");
  return new Map(
    mountains.map((land, i) => [land, bytes.subarray(i * tileBytes, (i + 1) * tileBytes)]),
  );
}

function shelter(tile: Uint8Array, index: number) {
  const height = tile[index];
  const x = index % side,
    z = Math.floor(index / side);
  const edge = Math.min(x, z, segments - x, segments - z);
  if (edge < 2) return 1;
  let basin = 0;
  for (const step of [2, Math.min(edge, 7)]) {
    const row = step * side;
    const sum = tile[index - step] + tile[index + step] + tile[index - row] + tile[index + row];
    basin += (sum * 0.25 - height) / step;
  }
  return 1 - 0.46 * smooth(-1.3, 5.4, basin);
}

export function makeIsland(land: Island, tile?: Uint8Array) {
  const { x, z, rx, rz, seed } = land;
  const density = land.height > 130 ? segments : land === headland ? 116 : 66;
  const p = surface(density, density, (u, v) => {
    const wx = x + (v - 0.5) * rx * 2.5;
    const wz = z + (u - 0.5) * rz * 2.5;
    const h = tile
      ? (tile[Math.round(v * segments) * side + Math.round(u * segments)] / 255) *
          (land.height + 3.5) -
        3.5
      : islandElevation(land, wx, wz);
    return [wx, h, wz];
  });
  const { vertices: a } = p;
  for (let i = 0; i < a.length; i += 12) {
    const px = a[i],
      py = a[i + 1],
      pz = a[i + 2],
      ny = a[i + 4];
    const detail = soil(px * 0.036, pz * 0.036, seed);
    const grass = smooth(0.53, 0.92, ny + (detail - 0.5) * 0.31) * smooth(1.8, 6.5, py);
    const size = land.height > 135 ? 58 : 21;
    a[i + 6] = (px + py * 0.71) / size;
    a[i + 7] = (-pz + py * 0.47) / size;
    a[i + 8] = 0.64 + detail * 0.36;
    a[i + 9] = grass;
    a[i + 10] = seed * 0.002;
    a[i + 11] = tile ? shelter(tile, i / 12) : 0.62 + 0.38 * ny;
  }
  return p;
}

export function createIslands(renderer: Renderer, art: Library, atlas: Uint8Array) {
  const tiles = reliefTiles(atlas);
  const kit = new SetBuilder(renderer);
  try {
    const stone = art.surface("strata", { variant: 6, normalScale: 0.67 });
    for (const island of islets)
      kit.add(
        makeIsland(island, tiles.get(island)),
        { ...stone, surface: "custom", occluder: true },
        { model: transform(), roughness: 0.95 },
      );
    const rock = art.surface("cliff", { normalScale: 0.9 });
    const classic = art.detail === "classic";
    const reefs = kit.group(art.mesh(classic ? "cliff-far" : "cliff"), {
      ...rock,
      occluder: classic,
    });
    for (const isle of islets.slice(0, 11)) {
      for (let j = 0; j < 11; j++) {
        const angle = j * 2.399;
        const r = 0.84 + sampleHash(j, isle.seed, 3) * 0.245;
        const center: Vec3 = [
          isle.x + Math.cos(angle) * r * isle.rx,
          -3.9,
          isle.z + Math.sin(angle) * r * isle.rz,
        ];
        reefs.push({
          model: transform(
            center,
            [0.05, Math.PI / 2 - angle, 0.015],
            [Math.min(1.1, isle.rx * 0.0082), 0.83 + r * isle.height * 0.01, 1.11],
          ),
          roughness: 0.96,
          tint: [1.38, 1.32, 1.23],
        });
      }
    }
    return kit;
  } catch (e) {
    kit.destroy();
    throw e;
  }
}

export const islandSurfaceWGSL = /* wgsl */ `
if(materialVariant()==6u){
 let stone=(.47+.62*s.albedo.r+.47*s.albedo.g)*vec3f(.61,.49,.37);
 let grain=s.albedo.r*1.5;
 let brush=vec3f(.038,.072,.025)*(.52+grain*1.32)+vec3f(.055,.047,.012)*noise(p*.27);
 let scree=mix(vec3f(.51,.46,.367),stone,smoothstep(.7,2.55,f.world.y));
 s.albedo=mix(scree*(.58+grain*.67),brush,f.color.g);
 s.roughness=.85;
 s.albedo*=(.76+.4*noise(p*.06))*mix(.3,1.,f.color.a);
 let fold=smoothstep(.44,.75,noise(p*.031)+noise(p*.103)*.24);
 let canopy=mix(vec3f(.048,.1,.037),vec3f(.108,.139,.048),fold);
 let forest=smoothstep(.37,.87,f.color.g+fold*.14)*smoothstep(6.,26.,f.world.y);
 let sunlit=mix(vec3f(.9,.96,1.08),vec3f(1.13,1.03,.91),fold);
 s.albedo=mix(s.albedo*sunlit,canopy*(f.color.a*f.color.a)*(grain+.67),forest*.92);
 return s;
}
`;
