import { component, randomStream, type World } from "@crystal/core";
import { transform } from "@crystal/geometry";
import { type Cell, Partition, source } from "@crystal/partition";
import type { Batch, Instance, Vec3 } from "@crystal/renderer";
import type { Memory } from "@crystal/resources";
import type { Library } from "@crystal/scenery";
import { allowsCascadePlant } from "../cascade/placement.ts";
import { reconcile, type ShadowBatch } from "../casters.ts";
import type { Collider, HeightAt } from "../flight/terrain.ts";
import { allowsDebris } from "../relic/placement.ts";

const edge = 1024;
const wallReach = 1740;
const seedBytes = 32 * 32 * 4 * Float32Array.BYTES_PER_ELEMENT;
const stoneReach = 196;
const cells = Array.from({ length: 32 * 32 }, (_, i) => {
  const x = (i & 31) - 16,
    z = (i >> 5) - 16;
  return { id: `scree:${x}:${z}`, x, z, ram: seedBytes };
});

const ridge = [
  [12882, -1572, 150],
  [12864, -1632, 48],
  [11944, -2296, 47],
  [12592, -1828, 23],
  [12288, -2048, 23],
  [12640, -1736, 16],
  [12880, -1856, 16],
  [13152, -1680, 16],
  [13096, -1184, 16],
  [12912, -1200, 16],
  [12752, -2128, 16],
];

const harbours = [
  [-1024, 2680, 320],
  [-2456, -4416, 230],
  [8224, -2016, 190],
  [5872, 7224, 100],
];
export function allowsRock(x: number, z: number, r: number) {
  if (!allowsDebris(x, z, r) || !allowsCascadePlant(x, z, r)) return false;
  for (const [a, b, c] of harbours)
    if (Math.abs(a - x) < c + r && (x - a) ** 2 + (z - b) ** 2 < (c + r) ** 2) return false;
  if (Math.abs(x - 8304) < 26 + r && Math.abs(z + 1766) < 130 + r) return false;
  if (Math.abs(x - 11712) < 512 + r && Math.abs(z - 12760) < 360 + r) return false;
  if (Math.abs(x - 2048) < 85 + r && Math.abs(z - 8483) < 92 + r) return false;
  if (Math.abs(x - 2048) < 27 + r && Math.abs(z - 8220) < 183 + r) return false;
  if (Math.abs(x - 4500) < 560 + r && Math.abs(z - 2800) < 480 + r) return false;
  if (
    (x + 8620) ** 2 + (z + 5350) ** 2 < (2800 + r) ** 2 ||
    (x - 1200) ** 2 + (z + 8750) ** 2 < (2900 + r) ** 2
  )
    return false;
  if (x > 11800 - r && x < 13200 + r && z > -2400 - r && z < -1000 + r) {
    for (const [a, b, c] of ridge) if ((x - a) ** 2 + (z - b) ** 2 < (c + r) ** 2) return false;
  }
  const u = 0.46947156 * (x + 7768) + 0.88294759 * (z - 6392);
  const v = 0.46947156 * (z - 6392) - 0.88294759 * (x + 7768);
  if (Math.abs(u) < 915 + r && Math.abs(v) < 95 + r) return false;
  if (u > -820 - r && u < -298 + r && v > -374 - r && v < -86 + r) return false;
  return Math.abs(u) >= 620 + r || v <= 79 - r || v >= 180 + r;
}

const address = (x: number, z: number) => (z + 16) * 32 + x + 16;

function geology(cell: Cell, sample: HeightAt, put: (box: Collider) => void) {
  const random = randomStream(Math.imul(0x59a88a5, 1 + address(cell.x, cell.z)) >>> 0);
  for (let i = 0; i < 26; i++) {
    const x = (cell.x + random()) * edge,
      z = (cell.z + random()) * edge;
    const h = sample(x, z);
    if (h < 1 || Math.abs(x) > 15960 || Math.abs(z) > 15960 || (x > 8150 && z > 9010)) continue;
    const dx = sample(x + 16, z) - sample(x - 16, z),
      dz = sample(x, z + 16) - sample(x, z - 16);
    const slope = Math.hypot(dx, dz) / 32;
    if (slope > 1.15 || random() > 0.023 + Math.min(0.327, slope * 0.62) + (h < 8 ? 0.28 : 0))
      continue;
    const angle = Math.atan2(dx, dz) + (random() - 0.5) * 0.57;
    const count = 1 + Math.floor(random() * 2.84);
    const scale = 0.39 + random() ** 2 * 2.67;
    for (let j = 0; j < count; j++) {
      const along = (j - (count - 1) * 0.5) * scale * 13;
      const across = (random() - 0.5) * scale * 4;
      const a = x + Math.cos(angle) * along + Math.sin(angle) * across;
      const b = z - Math.sin(angle) * along + Math.cos(angle) * across;
      const y = sample(a, b);
      const length = scale * (12 + random() * 7);
      const depth = scale * (3.7 + random() * 5.8);
      const height = scale * (4.1 + random() * 7.2);
      if (y < 1 || !allowsRock(a, b, length * 0.78)) continue;
      put({
        center: [a, y + height * 0.115, b],
        size: [length, height, depth],
        yaw: angle + (random() - 0.5) * 0.72,
      });
    }
  }
}

export function outcrops(sample: HeightAt, dry?: typeof allowsRock) {
  const ledger: Collider[] = [];
  for (const cell of cells) geology(cell, sample, (box) => ledger.push(box));
  return dry
    ? ledger.filter(({ center: [x, , z], size: [length] }) => dry(x, z, length * 0.78))
    : ledger;
}

function boulders(cell: Cell, sample: HeightAt, data = new Float32Array(seedBytes / 4)) {
  const random = randomStream(Math.imul(0x615afa5, 1 + address(cell.x, cell.z)) >>> 0);
  let k = 0;
  for (let j = 0; j < 1024; j++) {
    const x = cell.x * edge + ((j & 31) + random()) * 32;
    const z = cell.z * edge + ((j >> 5) + random()) * 32;
    if (!allowsRock(x, z, 18)) continue;
    const y = sample(x, z);
    if (y < -0.25) continue;
    const density = x > 8400 && z > 9900 ? 0.073 : y < 14 ? 0.76 : 0.54;
    if (random() > density) continue;
    data[k++] = x;
    data[k++] = y;
    data[k++] = z;
    data[k++] = Math.floor(random() * 0x1000000);
  }
  return data.subarray(0, k);
}
interface Stone extends Instance {
  motionId: number;
  distance: number;
  margin: number;
}
interface District {
  key: number;
  stones: Float32Array;
}
const district = component<District>("desert.scree");

// The collision ledger is resident. A new view can submit its walls on the
// first frame, without waiting for the partition to activate loose stones.
function nearby(eye: Vec3, reach: number, visit: (key: number) => void) {
  const low = (v: number) => Math.max(-16, Math.floor((v - reach) / edge));
  const high = (v: number) => Math.min(15, Math.floor((v + reach) / edge));
  const right = high(eye[0]),
    south = high(eye[2]),
    left = low(eye[0]);
  for (let z = low(eye[2]); z <= south; z++)
    for (let x = left; x <= right; x++) visit(address(x, z));
}

function strata(items: Stone[], eye: Vec3, key: number, walls: readonly Collider[]) {
  for (const [i, box] of walls.entries()) {
    const {
      center: [x, y, z],
      size: [w, h, d],
      yaw = 0,
    } = box;
    const distance = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
    const far = Math.min(wallReach, 716 + w * 24);
    if (distance > far) continue;
    const margin = far - distance - 325;
    const fade = Math.max(0, -margin / 325);
    const model = transform(
      [x + Math.sin(yaw) * d * 0.15, y - h * (0.587 + fade * 1.85), z + Math.cos(yaw) * d * 0.15],
      [0.19 * Math.cos(0.39 * z), yaw, Math.sin(0.12 * x) * 0.117],
      [w / 16, h / 5.8, d / 5.7],
    );
    const ochre = 0.84 + 0.31 * Math.cos(0.17 * x + 0.54 * z);
    const tint: Vec3 = y > 1400 ? [0.84, 0.8, 0.77] : [ochre, 0.797 * ochre, 0.624 * ochre];
    items.push({
      model,
      tint,
      roughness: 0.94,
      motionId: key * 128 + i,
      distance: distance / far,
      margin,
    });
  }
}
function debris(large: Stone[], chips: Stone[], eye: Vec3, cell: District, at: HeightAt) {
  const v = cell.stones;
  for (let k = 0; k < v.length; k += 4) {
    const x = v[k],
      y = v[k + 1],
      z = v[k + 2];
    if ((x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2 > stoneReach ** 2) continue;
    const rand = randomStream(v[k + 3]);
    const count = 4 + Math.floor(rand() * 11);
    const size = 0.37 + rand() * 0.89;
    for (let i = 0; i < count; i++) {
      const phi = rand() * Math.PI * 2;
      const radius = rand() ** 0.73 * 16;
      const a = x + Math.sin(phi) * radius,
        b = z + Math.cos(phi) * radius;
      const chip = i >= 3;
      const height = size * (chip ? 0.03 + rand() * 0.17 : 0.45 + rand() * 0.64);
      const roughness = 0.82 + rand() * 0.18;
      const spin = rand() * 6.28;
      const far = chip ? Math.min(76, 44 + height * 152) : Math.min(178, 57 + height * 130);
      const dx = a - eye[0],
        dz = b - eye[2];
      if (dx * dx + dz * dz > far * far) continue;
      const h = at(a, b);
      if (h < -0.07) continue;
      const distance = Math.sqrt(dx * dx + dz * dz + (h - eye[1]) ** 2) / far;
      if (distance >= 1) continue;
      const keep = 0.65 - distance;
      const fade = Math.max(0, -keep / 0.35);
      const scale = chip ? height * 27 : height;
      const model = transform(
        [a, h - height * ((chip ? 0.24 : 0.28) + fade * 0.97), b],
        [chip ? 0.07 : 0.18, spin, 0.04 + Math.sin(phi) * 0.09],
        [scale, scale * 0.94, scale * 1.03],
      );
      const c = 0.76 + 0.21 * Math.cos(phi * 2);
      const tint: Vec3 = h > 1400 ? [c, c * 0.95, c * 0.89] : [c, 0.754 * c, 0.58 * c];
      const motionId = cell.key * 16384 + 4 * k + i;
      (chip ? chips : large).push({
        model,
        tint,
        roughness,
        motionId,
        distance,
        margin: far * keep,
      });
    }
  }
}

function breakage(items: Stone[], eye: Vec3, at: HeightAt, seeds: Stone[]) {
  for (const { model: m, motionId } of seeds) {
    const x = m[12],
      y = m[13],
      z = m[14];
    const range = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
    if (range > 50) continue;
    const random = randomStream(Math.imul(83429011, motionId) >>> 0);
    const striae = random() * 6.28,
      span = 0.55 + random() * 0.89;
    const count = 7 + Math.floor(random() * 16);
    for (let i = 0; i < count; i++) {
      const angle = striae + random() * random() * 5.28;
      const radius = span * (0.87 + random() ** 1.66 * 5.71);
      const a = x + Math.sin(angle) * radius,
        b = z + Math.cos(angle) * radius;
      const size = 0.041 + 0.196 * random() ** 2;
      const rot: Vec3 = [(random() - 0.5) * 0.51, angle + random() * 3, random() * 0.17];
      const d = range / (22 + size * 100);
      if (d >= 1) continue;
      const base = at(a, b);
      if (base < 0 || !allowsRock(a, b, 0.66)) continue;
      const fade = Math.max(0, (d - 0.57) / 0.43);
      const p: Vec3 = [a, base - size * (0.23 + fade), b];
      const model = transform(p, rot, [size * 36, size * 28, size * 22]);
      items.push({
        model,
        tint: [0.98, 0.83, 0.74],
        roughness: 0.96,
        motionId: -1 - 32 * motionId - i,
        distance: d,
        margin: 0,
      });
    }
  }
}

function nearest(items: Stone[], limit: number) {
  items.sort((a, b) => a.distance - b.distance || a.motionId - b.motionId);
  if (items.length > limit) items.length = limit;
  return items;
}

// At most four near cells can intersect a 196 m radius. One scratch page
// bridges a cold cut using the same seeds until the ECS districts take over.
function bridgeCut(
  memory: Memory,
  missing: Set<number>,
  sample: HeightAt,
  emit: (row: District) => void,
) {
  if (!missing.size) return true;
  const { ram } = memory.status();
  if (ram.limit - ram.used < seedBytes) return false;
  const lease = memory.reserve("Cut stone seeds", { ram: seedBytes });
  try {
    const page = new Float32Array(seedBytes / 4);
    for (const key of missing) emit({ key, stones: boulders(cells[key], sample, page) });
    return true;
  } finally {
    lease.release();
  }
}
export function createScree(
  world: World,
  memory: Memory,
  sample: HeightAt,
  dry?: typeof allowsRock,
) {
  const boxes = outcrops(sample, dry);
  const stoneHeight = dry ? (x: number, z: number) => (dry(x, z, 1) ? sample(x, z) : -1) : sample;
  const byCell = cells.map((): Collider[] => []);
  for (const box of boxes) {
    const index = address(Math.floor(box.center[0] / edge), Math.floor(box.center[2] / edge));
    byCell[index].push(box);
  }
  const observer = world.create();
  let revision = 0;
  let complete = true;
  const partition = new Partition<District>({
    cells,
    cellSize: edge,
    memory,
    hysteresis: 143,
    maxLoads: 8,
    load(cell) {
      const key = address(cell.x, cell.z);
      return { key, stones: boulders(cell, sample) };
    },
    activate({ world, create }, data) {
      world.set(create(), district, data);
      revision++;
    },
    save() {
      revision++;
    },
  });
  const current = world.query(district);
  function follow([x, , z]: Vec3) {
    world.set(observer, source, { x, z, radius: 1810, target: "active" });
  }
  function select(eye: Vec3) {
    const cliffs: Stone[] = [],
      large: Stone[] = [],
      chips: Stone[] = [];
    nearby(eye, wallReach, (key) => strata(cliffs, eye, key, byCell[key]));
    const missing = new Set<number>();
    nearby(eye, stoneReach, (key) => missing.add(key));
    const emit = (row: District) => debris(large, chips, eye, row, stoneHeight);
    current.each((_, row) => {
      if (missing.delete(row.key)) emit(row);
    });
    // A stationary camera can lose or regain loose casters between ECS steps.
    const ready = bridgeCut(memory, missing, sample, emit);
    if (ready !== complete) {
      complete = ready;
      revision++;
    }
    breakage(chips, eye, stoneHeight, large);
    return [nearest(cliffs, 128), nearest(large, 192), nearest(chips, 384)];
  }
  function destroy() {
    partition.dispose();
    world.destroy(observer);
  }
  return {
    partition,
    follow,
    select,
    boxes,
    destroy,
    get revision() {
      return revision;
    },
  };
}

function casters(source: Batch, stride: number) {
  const batch: ShadowBatch = {
    mesh: source.mesh,
    shadowOnly: true,
    castShadow: true,
    revision: 0,
    instances: [],
  };
  const desired = new Map<number, Instance>();
  let origin: Vec3 = [Infinity, Infinity, Infinity];
  let generation = -1;
  function update(eye: Vec3, stones: Stone[], revision: number) {
    const d = Math.hypot(eye[0] - origin[0], eye[1] - origin[1], eye[2] - origin[2]);
    if (generation === revision && d < stride) return;
    origin = [...eye];
    generation = revision;
    // Fading stones sink into the terrain. A full stride of headroom
    // keeps the caster and visible transform identical until the next cut.
    for (const { margin, model, motionId } of stones) {
      if (margin < stride) continue;
      const id = -1 - motionId;
      desired.set(id, { model, motionId: id });
    }
    reconcile(batch, desired);
  }
  return { batch, update };
}

export function rockBatches(
  art: Pick<Library, "surface" | "mesh">,
  scree: ReturnType<typeof createScree>,
) {
  const batches: Batch[] = ["slab", "talus", "shale"].map((name, i) => ({
    mesh: art.mesh("rocks", i),
    ...art.surface(name, { normalScale: 0.82, variant: i === 0 ? 1101 : 1102 }),
    surface: "custom",
    occluder: i === 0,
    castShadow: false,
    instances: [],
  }));
  const sun = [casters(batches[0], 64), casters(batches[1], 12)];
  const draws = [...batches, ...sun.map((s) => s.batch)];
  function update(eye: Vec3) {
    const levels = scree.select(eye);
    for (const [i, row] of sun.entries()) row.update(eye, levels[i], scree.revision);
    for (const [i, b] of batches.entries()) b.instances = levels[i];
    return draws.filter((b) => b.instances.length > 0);
  }
  return { update, counts: () => batches.map((b) => b.instances.length) };
}
