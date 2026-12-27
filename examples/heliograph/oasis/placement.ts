import { type Memory, ResourceScope } from "@crystal/resources";
import type { HeightAt } from "../flight/terrain.ts";

export const lakes = [
  { name: "jade", x: 5272, z: 10872, level: 68, salt: 0.13 },
  { name: "amber", x: 5128, z: 10456, level: 74, salt: 0.76 },
  { name: "mirror", x: 7672, z: 10600, level: 68, salt: 0.28 },
  { name: "rose", x: 7976, z: 11008, level: 65, salt: 0.91 },
  { name: "flame", x: 8824, z: 11400, level: 62, salt: 1 },
  { name: "sedge", x: 5656, z: 12008, level: 69, salt: 0.43 },
] as const;
export const step = 8;
const west = 4352,
  north = 9728,
  east = 9088,
  south = 12288;
const width = (east - west) / step + 1,
  rows = (south - north) / step + 1;
const slots = width * rows;
const offsets = [1, -1, width, -width, width + 1, width - 1, -width + 1, -width - 1];
const toX = (i: number) => west + (i % width) * step;
const toZ = (i: number) => north + Math.floor(i / width) * step;

// Mark only samples connected to a surveyed spring. A changed height field
// which drains out of this region must never produce an open water wall.
function fill(ids: Uint8Array, queue: Uint32Array, index: number, terrain: HeightAt) {
  const { x, z, level } = lakes[index];
  const seed = (x - west) / step + width * ((z - north) / step);
  if (ids[seed] || !(terrain(x, z) < level)) return;
  queue[0] = seed;
  ids[seed] = index + 1;
  let tail = 1;
  for (let j = 0; j < tail; j++) {
    const i = queue[j];
    const c = i % width;
    if (c === 0 || c === width - 1 || i < width || i >= slots - width) {
      for (let k = 0; k < tail; k++) ids[queue[k]] = 0;
      return;
    }
    for (const d of offsets) {
      const next = i + d;
      if (ids[next] || !(terrain(toX(next), toZ(next)) < level)) continue;
      ids[next] = index + 1;
      queue[tail++] = next;
    }
  }
}

function map(terrain: HeightAt, memory?: Memory) {
  const scratch = memory?.reserve("Oasis drainage queue", { ram: slots * 4 });
  try {
    const ids = new Uint8Array(slots),
      queue = new Uint32Array(slots);
    for (let k = 0; k < lakes.length; k++) fill(ids, queue, k, terrain);
    return ids;
  } finally {
    scratch?.release();
  }
}

export function createWetland(terrain: HeightAt, memory?: Memory) {
  return ResourceScope.build((scope) => {
    const ticket = memory?.reserve("Oasis shoreline index", { ram: slots });
    if (ticket) scope.defer(() => ticket.release());
    let ids = map(terrain, memory);
    scope.defer(() => {
      ids = new Uint8Array(0);
    });
    function check() {
      if (!ids.length) throw Error("Wetland released");
    }
    function line(x: number, z: number) {
      if (x < west || x >= east || z < north || z >= south) return -Infinity;
      const i = Math.floor((x - west) / step) + width * Math.floor((z - north) / step);
      const id = ids[i] || ids[i + 1] || ids[i + width] || ids[i + width + 1];
      return id ? lakes[id - 1].level : -Infinity;
    }
    function heightAt(x: number, z: number) {
      check();
      return Math.max(terrain(x, z), line(x, z));
    }
    function levelAt(x: number, z: number) {
      check();
      const level = line(x, z);
      return level > 0 && terrain(x, z) < level ? level : 0;
    }
    // Dry samples keep their elevation. Submerged samples store signed depth
    // relative to the local waterline, including lakes above the salt flat.
    function reliefAt(x: number, z: number) {
      check();
      const floor = terrain(x, z),
        level = line(x, z);
      return floor < level ? floor - level : floor;
    }
    function allowsPlant(x: number, z: number, r: number) {
      check();
      if (x + r < west || x - r > east || z + r < north || z - r > south) return true;
      return !(
        levelAt(x, z) ||
        levelAt(x + r, z) ||
        levelAt(x - r, z) ||
        levelAt(x, z + r) ||
        levelAt(x, z - r)
      );
    }
    function visit(sample: (lake: number, x: number, z: number) => void) {
      check();
      for (let i = 0; i < slots; i++) if (ids[i]) sample(ids[i] - 1, toX(i), toZ(i));
    }
    return { heightAt, terrain, levelAt, reliefAt, allowsPlant, visit };
  });
}
export type Wetland = ReturnType<typeof createWetland>;
