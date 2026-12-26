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

// Eight horizon angles on the actual mesh, including the non-square erosion tiles.
// The unused blue channel becomes the visible fraction of the sky above the rock.
function horizons(points: Float32Array, n: number, land: Island) {
  const row = n + 1;
  for (let d = 0; d < 8; d++) {
    const x = Math.round(Math.sin(d * Math.PI * 0.25)),
      z = Math.round(Math.cos(d * Math.PI * 0.25));
    const reach = n / (2.5 * Math.hypot(x * land.rx, z * land.rz));
    const stride = 12 * (x * row + z);
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const k = 12 * (i * row + j);
        const y = points[k + 1];
        if (y <= 0) continue;
        let slope = 0;
        const stops = Math.min(x > 0 ? n - i : x < 0 ? i : n, z > 0 ? n - j : z < 0 ? j : n, 32);
        for (let r = 1; r <= stops; r *= 2)
          slope = Math.max(slope, (points[k + stride * r + 1] - y) / r);
        slope *= reach;
        points[k + 10] -= (0.125 * slope) / Math.sqrt(1 + slope * slope);
      }
  }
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
    // A tapered apron eases the eroded walls into the sea. Retain the sampled crests.
    const apron = tile && h > 0 ? 0.516 + 0.484 * smooth(0.08, 0.93, h / land.height) : 1;
    return [wx, h * apron, wz];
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
    a[i + 10] = 1;
    a[i + 11] = tile ? shelter(tile, i / 12) : 0.62 + 0.38 * ny;
  }
  horizons(a, density, land);
  return p;
}

export function createIslands(renderer: Renderer, art: Library, atlas: Uint8Array) {
  const tiles = reliefTiles(atlas);
  const kit = new SetBuilder(renderer);
  try {
    const stone = art.surface("strata", { variant: 6, normalScale: 0.482 });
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
 let sky=f.color.b;
 let y=f.world.y;
 let pixel=max(length(worldDx),length(worldDy));
 let grain=s.albedo.r*1.53;
 let slope=saturate(f.normal.y);
 let slopeRock=1.-smoothstep(.45,.935,slope);
 let broad=noise(p*.017);
 let face=noise(p*.066+3.11*broad);
 let seam=noise(p*.253+2.62*face);
 let height=y+dot(f.world.xz,vec2f(.147,.041))+13.*broad+3.8*face+1.774*seam;
 let bedding=noise(vec2f(height*.142,dot(p,vec2f(.022,.011))));
 let edge=1.-smoothstep(.0,.13,abs(fract(.215*height)-.5));
 let micro=1.-smoothstep(.78,3.99,pixel);
 let stratum=mix(.817,1.113,bedding)-.241*edge*micro;
 let exposure=.414+.586*sky;
 let lichen=smoothstep(.471,.728,.41*face+.26*seam+.33*broad);
 let stone=mix(vec3f(.329,.278,.217),vec3f(.526,.391,.235),bedding);
 let scree=mix(vec3f(.513,.421,.287),stone,smoothstep(1.428,5.66,y));
 let shale=mix(vec3f(.114,.126,.118),scree,smoothstep(.373,.794,broad+.246*face));
 let cover=vec3f(.064,.093,.026)*(.45+grain*1.34)+vec3f(.107,.092,.025)*face;
 let canopy=mix(vec3f(.016,.041,.023),vec3f(.076,.118,.028),lichen);
 let forest=smoothstep(.24,.887,f.color.g+.343*lichen-.175*sky)*smoothstep(4.,22.,y);
 let conifers=mix(cover,canopy*(grain+.617)*(.64+.53*seam),forest);
 let cliff=shale*(.611+grain*.851)*stratum*(.77+.433*face);
 let habitat=saturate(f.color.g*1.19-.18*seam+.117*lichen);
 s.albedo=mix(cliff,conifers,habitat)*mix(.472,1.,f.color.a)*exposure;
 s.albedo*=mix(vec3f(.79,.87,1.031),vec3f(1.17,1.04,.91),sky);
 s.occlusion*=.331+.669*sky;
 s.roughness=.836+.091*slopeRock;
 return s;
}
`;
