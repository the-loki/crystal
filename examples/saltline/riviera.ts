import type { Plant, Species } from "@crystal/flora";
import { surface, transform, type Vec3 } from "@crystal/geometry";
import type { Batch, Instance, Renderer } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { SetBuilder } from "./build.ts";
import { stands } from "./festival/stands.ts";
import { ridge, sampleHash, smooth, soil } from "./islands.ts";
import { bridge, road, roadEnd, roadStart, trackPosition } from "./road.ts";
import { parallelEnd, terrace } from "./town/terrain.ts";

export function district(d: number) {
  return Math.max(
    smooth(-103, -70, d) * smooth(245, 215, d),
    smooth(825, 848, d) * smooth(1164, 1130, d),
    smooth(1387, 1420, d) * smooth(2040, 2005, d),
  );
}

function quay(d: number, lane: number, base: number) {
  const first = d < 1300;
  const across = first ? 45.3 : 53.95;
  const apron = first ? 0.5 : 0.71;
  return (
    base +
    (apron - base) * smooth(24, across - 6, -lane) -
    6 * smooth(across + 1, across + 5, -lane)
  );
}

function slope(d: number, lane: number) {
  const town = district(d),
    u = Math.abs(lane);
  const base = terrace(d, Math.min(lane, 152)) - 0.069;
  const rough = soil(d * 0.055, lane * 0.071, 38);
  if (lane < 0) {
    const apron = smooth(8, 26, u);
    const irregular = soil(d * 0.014, 7.27) * 15 + rough * 7;
    const boundary = 37 + irregular;
    const fall = smooth(13 + town * 13, boundary, u);
    const wild = base * (1 - fall) - fall * 5 + apron * (rough - 0.53) * 6 * (1 - town);
    const port = Math.max(
      smooth(937, 994, d) * smooth(1092, 1048, d),
      smooth(1585, 1610, d) * smooth(1698, 1673, d),
    );
    return wild + (quay(d, lane, base) - wild) * port;
  }
  const bank = terrace(d, Math.min(lane, 10)) - 0.069;
  const natural = smooth(10, 19, lane) * (0.94 + rough * 3.8);
  const cliff = smooth(15 + rough * 4, 33 + rough * 6, lane) * (11 + rough * 7);
  const crest = soil(d * 0.012, lane * 0.013) * 0.71 + ridge(d * 0.017, lane * 0.026) * 0.74;
  const wild = bank + natural + cliff + smooth(25, 145, lane) * (11 + crest * 61);
  const hills = wild + (base - wild) * town;
  const summit =
    53 + 52 * ridge(d * 0.006, lane * 0.011) + 0.13 * lane + soil(d * 0.003, lane * 0.004) * 74;
  if (lane <= 152) return hills;
  const weathering = ridge(d * 0.023, lane * 0.034, 142);
  const basin = soil(d * 0.016, lane * 0.0077, 726);
  const climb = smooth(151, 271 + basin * 65, lane);
  const outcrop = smooth(152, 184, lane) * (1 - smooth(264, 359, lane));
  return hills + (summit - hills) * climb + outcrop * (29 * weathering + 53 * basin - 15);
}
export function coastPoint(d: number, lane: number): Vec3 {
  // Hand off the outer ridges to a world axis before inside bends self-intersect.
  const parallel = Math.max(-90, Math.min(parallelEnd, lane));
  const [x, , z] = trackPosition(d, parallel);
  const reach = Math.max(0, lane - 19) * 0.22;
  const land = Math.max(
    smooth(bridge[0] + 28 + reach, bridge[0] + reach, d),
    smooth(bridge[1] - 29 - reach, bridge[1] - reach, d),
  );
  const end = smooth(roadStart, roadStart + 32, d) * smooth(roadEnd, roadEnd - 40, d);
  const height = -6 + (slope(d, lane) + 6) * end * land;
  return [x + (lane - parallel), height, z];
}

const highStart = 155,
  highPitch = 7;
const lanes = [
  -89,
  -72,
  -65,
  -60,
  -58,
  -57,
  -56,
  -55,
  -54,
  -52,
  -50,
  -48,
  -47,
  -46,
  -45,
  -44,
  -42,
  -40,
  -38,
  -36,
  -34,
  -32,
  -30,
  -28,
  -26,
  -24,
  -22,
  -20,
  -18,
  -16,
  -14,
  -12,
  -10,
  -9,
  -8,
  -7.8,
  0,
  7.8,
  8,
  9,
  10,
  11,
  12,
  13,
  14,
  15,
  16,
  17,
  18,
  19,
  21,
  22,
  23,
  24,
  ...Array.from({ length: 8 }, (_, i) =>
    [25, 26, 27, 29, 32, 35, 38, 40].map((n) => n + i * 16),
  ).flat(),
  ...Array.from({ length: 39 }, (_, i) => highStart + i * highPitch),
];
// Sample the rendered triangles. Analytic heights differ by metres on the coarser upper lanes.
export function uplandPoint(d: number, lane: number): Vec3 {
  const a = Math.floor(d);
  const b = highStart + highPitch * Math.floor((lane - highStart) / highPitch);
  const u = d - a,
    v = (lane - b) / highPitch;
  const other = u + v > 1;
  const first = other ? coastPoint(a + 1, b + highPitch) : coastPoint(a, b);
  const east = coastPoint(a, b + highPitch),
    north = coastPoint(a + 1, b);
  const w = other ? 1 - v : u,
    s = other ? 1 - u : v;
  const coordinate = (i: number) => first[i] * (1 - w - s) + north[i] * w + east[i] * s;
  return [coordinate(0), coordinate(1), coordinate(2)];
}

export function hillside(a: number, b: number) {
  const count = lanes.length - 1;
  const mesh = surface(b - a, count, (u, v) =>
    coastPoint(a + (b - a) * u, lanes[Math.round(v * count)]),
  );
  const verts = mesh.vertices;
  for (let i = 0; i < verts.length; i += 12) {
    const x = verts[i],
      y = verts[i + 1],
      z = verts[i + 2],
      ny = verts[i + 4];
    const lane = lanes[Math.round(verts[i + 7] * count)];
    const d = a + verts[i + 6] * (b - a);
    const shelf = smooth(0.56, 0.95, ny) * smooth(0.42, 4, y);
    const noise = soil(x * 0.18, z * 0.18);
    const field = smooth(8, 11.5, Math.abs(lane)) * (0.79 + 0.27 * noise);
    const size = 4.7;
    verts[i + 6] = (x + y * 0.73) / size;
    verts[i + 7] = (-z + y * 0.55) / size;
    verts[i + 8] = 0.6 + 0.4 * noise;
    verts[i + 9] = shelf * field;
    verts[i + 10] = district(d) * smooth(27, 21, Math.abs(lane));
    verts[i + 11] = 1 - 0.8 * smooth(134, 179, lane);
  }
  return mesh;
}

export const rivieraSurfaceWGSL = /* wgsl */ `
if(materialVariant()==7u){
 let grain=s.albedo.r*1.12+s.albedo.g*.45;
 let strata=vec3f(.54,.46,.385)*(.46+grain);
 let stone=mix(vec3f(.55,.47,.35)*(.67+grain),strata,smoothstep(.7,3.2,f.world.y));
 let pine=vec3f(.091,.133,.038)*(.51+grain)+vec3f(.044,.026,.007)*noise(p*.43);
 let grass=mix(pine,vec3f(.164,.187,.065)*(.66+grain),noise(p*.09));
 s.albedo=mix(stone,grass,f.color.g);
 s.albedo=mix(s.albedo,vec3f(.372,.331,.269)*(.46+grain),f.color.b*.69);
 s.albedo*=.76+.37*noise(p*.25);
 let high=1.-f.color.a;
 if(high>.0){
   let ridge=noise(p*.011);
   let bed=noise(p*.054+ridge);
   let moss=noise(p*.19+bed);
   let bush=smoothstep(.18,.621,.667*bed+.39*moss+.338*f.color.g);
   let forests=mix(vec3f(.035,.058,.024),vec3f(.168,.178,.069),ridge)*(.33+.721*moss+.449*grain);
   let limestone=stone*(.47+.491*bed+.28*moss);
   s.albedo=mix(s.albedo,mix(limestone,forests,bush),min(1.,high*1.25));
 }
 s.roughness=.875;
 return s;
}
`;

function crag(
  d: number,
  lane: number,
  base: number,
  width: number,
  height: number,
  depth: number,
  tone: number,
): Instance {
  const [x, , z] = trackPosition(d, lane);
  const model = transform(
    [x, base, z],
    [0, road(d).yaw - Math.PI / 2, 0],
    [width / 92, height / 9.3, depth],
  );
  return { model, roughness: 0.88, tint: [tone, tone * 0.987, tone * 0.965] };
}
export function reefStones() {
  const rows: Instance[] = [];
  for (const [first, end] of [
    [246, 451],
    [1169, 1379],
  ]) {
    for (let d = first; d < end; d += 43) {
      const k = sampleHash(d, 23, 88);
      rows.push(crag(d, 24, road(d).y - 2.18, 52, 19 + 8 * k, 1.92, 1.61 + 0.37 * k));
      rows.push(crag(d + 19, 47, road(d).y + 13, 76, 27 + 14 * k, 3.41, 1.64 + 0.28 * k));
    }
  }
  for (let d = -117; d <= 2100; d += 43) {
    const k = sampleHash(d, 6, 9);
    if ((d > 456 && d < 852) || (d > 957 && d < 1091) || (d > 1576 && d < 1709)) continue;
    const edge = d > 1430 ? 36 : 39;
    rows.push(
      crag(d, -edge, -3.2, 55, road(d).y * (0.58 + k * 0.29) + 4, 1.62 + 0.34 * k, 1.56 + 0.55 * k),
    );
  }
  return rows;
}

function grovePatch(
  result: Plant[],
  d: number,
  lane: number,
  kind: Species,
  height: number,
  drop: number,
) {
  const [x, y, z] = coastPoint(d, lane);
  if (d > 1167 && d < 1360 && Math.abs(lane) < 18 && height > 1.65) return;
  if (y > drop + 0.32) result.push({ position: [x, y - drop, z], kind, height });
}

export function planting() {
  const result: Plant[] = [];
  for (let i = 0; i < 2780; i++) {
    const r = (n: number) => sampleHash(i, n, 819);
    const d = -80 + r(0) * 2120;
    if (district(d) < 0.87) continue;
    const lane = highStart + r(1) * 92;
    const forest = soil(d * 0.048, lane * 0.058, 62);
    if (forest < 0.29) continue;
    const size = 6.1 + 8.812 * r(5);
    const [x, y, z] = uplandPoint(d, lane);
    result.push({
      kind: r(3) > 0.27 ? "pine" : "cypress",
      position: [x, y - 0.781, z],
      height: size,
    });
  }
  for (let i = 0; i < 16400; i++) {
    const r = (n: number) => sampleHash(i, n, 100);
    const d = -124 + r(0) * 2220;
    if (d > 465 && d < 827) continue;
    const town = district(d);
    if (i % 6 === 0) {
      const lane = 18 + r(3) * 140,
        scale = 6 + r(5) * 9;
      if (town > 0.27 && lane < 150) continue;
      grovePatch(result, d, lane, r(8) > 0.31 ? "pine" : "cypress", scale, 0.88);
      continue;
    }
    const side = i % 2 ? -1 : 1;
    const lane = side * (8.52 + r(1) ** 1.5 * (town > 0.2 ? 1.45 : 5.85));
    const patch = soil(d * 0.23, side * 0.15);
    if (patch > 0.48 && i % 3 === 2) continue;
    const mature = patch > 0.38 && town < 0.35 && r(2) > 0.81;
    if (mature && Math.abs(lane) > 11.079) {
      grovePatch(result, d, lane, r(3) > 0.67 ? "cypress" : "pine", 5 + r(5) * 8, 0.45);
    } else if (r(6) > 0.87 && Math.abs(lane) > 9.44) {
      grovePatch(result, d, lane, "shrub", 0.7 + r(5) * 0.86, 0.12);
    } else {
      const lavender = patch > 0.51 && r(4) > 0.2;
      grovePatch(
        result,
        d,
        lane,
        lavender ? "lavender" : "grass",
        (lavender ? 0.38 : 0.1) + r(5) * 0.28,
        0.018,
      );
    }
  }
  for (let d = -80; d < 2011; d += 14) {
    if (
      district(d) < 0.97 ||
      (d >= 982 && d <= 997) ||
      (d > 30 && d < 81) ||
      (d > 1780 && d < 1845)
    )
      continue;
    const side = d % 4 === 0 ? 1 : -1;
    if (side < 0 && stands.some((s) => Math.abs(d - s.d) < 12.8)) continue;
    grovePatch(
      result,
      d,
      side * 9.42,
      side > 0 && d < 1430 ? "cypress" : "palm",
      6.8 + sampleHash(d, 24, 55) * 2.8,
      0.27,
    );
  }
  for (let i = 0; i < 1840; i++) {
    const r = (n: number) => sampleHash(i, n, 19);
    const d = i % 2 ? 225 + r(0) * 238 : 1143 + r(0) * 254;
    const lane = 13.1 + r(1) * 12.7;
    const damping = smooth(13, 22, lane);
    const shade = soil(d * 0.087, lane * 0.133);
    if (shade < 0.22) continue;
    const size = 0.8 + r(2) * 1.8 + 1.2 * shade;
    grovePatch(result, d, lane, "shrub", size, 0.28 + 0.33 * damping);
    if (r(5) > 0.52)
      grovePatch(result, d + 0.7, lane - 1.42, "lavender", 0.62 + r(4) * 0.49, 0.158);
  }
  return result;
}

export function createRiviera(renderer: Renderer, art: Library) {
  const kit = new SetBuilder(renderer);
  try {
    const terrain = art.surface("strata", { variant: 7, normalScale: 0.83 });
    for (let d = roadStart; d < roadEnd; d += 120) {
      if (d > 495 && d + 120 < 792) continue;
      kit.add(
        hillside(d, d + 120),
        { ...terrain, surface: "custom", occluder: true },
        { model: transform(), roughness: 0.89 },
      );
    }
    const cliff = art.surface("cliff", { normalScale: 0.79 });
    const stones = reefStones();
    if (art.detail !== "classic") {
      kit.group(art.mesh("cliff"), cliff).push(...stones);
      return Object.assign(kit, { update() {}, plants: planting(), levels: () => [stones.length] });
    }
    const groups = ["cliff", "cliff-mid", "cliff-far"].map((name) => {
      const instances = kit.group(art.mesh(name), { ...cliff, occluder: true });
      const batch = kit.batches[kit.batches.length - 1] as Batch & { revision: number };
      return { instances, batch, count: 0, dirty: false };
    });
    function update(eye: Vec3) {
      for (const stone of stones) {
        const m = stone.model;
        const distance = Math.hypot(eye[0] - m[12], eye[1] - m[13], eye[2] - m[14]);
        if (distance > 1310) continue;
        const group = groups[distance < 65 ? 0 : distance < 253 ? 1 : 2];
        const index = group.count++;
        if (group.instances[index] !== stone) {
          group.instances[index] = stone;
          group.dirty = true;
        }
      }
      for (const g of groups) {
        if (g.dirty || g.count !== g.instances.length) {
          g.instances.length = g.count;
          g.batch.revision++;
        }
        g.count = 0;
        g.dirty = false;
      }
    }
    return Object.assign(kit, {
      update,
      plants: planting(),
      levels: () => groups.map((g) => g.instances.length),
    });
  } catch (error) {
    kit.destroy();
    throw error;
  }
}
