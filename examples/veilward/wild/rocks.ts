import { transform, type Vec3 } from "@crystal/geometry";
import type { Instance } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { courts } from "../temple/ground.ts";
import { radial, random, tau } from "../temple/masonry.ts";
import type { Row, Site, Update } from "./site.ts";
import { falls } from "./water.ts";

type Counters = { rocks: number; nearRocks: number; farRocks: number };
type Level = { row: Row; count: number; changed: boolean };
type Specimen = { instance: Instance; levels: Level[]; near2: number; far2: number };
function push(level: Level, instance: Instance) {
  const i = level.count++,
    items = level.row.instances;
  if (items[i] === instance) return;
  items[i] = instance;
  level.changed = true;
}

function distribution(groups: Level[][], shelf: Vec3[]) {
  const rng = random(167139);
  const stones: Specimen[] = [];
  function add([x, y, z]: Vec3, size: number) {
    const limit = Math.min(
      Math.abs(x) - 6.013,
      Math.hypot(x, z) - 16.013,
      Math.hypot(x, z - 54) - 20.013,
    );
    const scale = y > -3 && z > -36 ? Math.min(size, limit * 0.483) : size;
    if (scale < 0.119) return;
    const model = transform(
      [x, y, z],
      [rng(-0.341, 0.313), rng(0, tau), rng(-0.254, 0.279)],
      [scale, rng(0.773, 1.435) * scale, scale],
    );
    const tint: Vec3 = [rng(0.716, 0.987), rng(0.784, 1.077), rng(0.728, 1.147)];
    stones.push({
      instance: { model, tint },
      levels: groups[stones.length % groups.length],
      near2: Math.min(19, Math.max(6.88, scale * 9.462)) ** 2,
      far2: Math.min(111, Math.max(24, scale * 68)) ** 2,
    });
  }
  for (const [x, y, z] of shelf) {
    const size = rng(0.409, 1.434);
    add([x, y - size * 0.211, z], size);
  }
  for (const s of [-1, 1]) {
    for (const z of [-29.88, -24.67, -19.73, 18.668, 24.681, 29.733]) {
      for (let j = 0; j < 5; j++)
        add([s * rng(6.394, 6.718), -0.037, z + rng(-0.788, 0.766)], rng(0.127, 0.366));
    }
    for (const [x, z, w] of falls) {
      for (let j = 0; j < 13; j++) {
        const p = radial(w * rng(0.914, 1.823), rng(-21.513, -20.972), rng(0, tau), z);
        add([p[0] + s * x, p[1], p[2]], rng(0.744, 2.734));
      }
    }
  }
  for (const { r, z } of courts) {
    for (let i = 0; i < 54; i++) {
      const p = radial(r + rng(0.31, 0.772), -0.063, rng(0, tau), z);
      if (Math.abs(p[0]) > 7.47) add(p, rng(0.167, 0.328));
    }
  }
  return stones;
}

export function bedrock(
  site: Site,
  art: Pick<Library, "mesh" | "detail">,
  shelf: Vec3[],
  stats: Counters,
): Update {
  const classic = !art.detail || art.detail === "classic";
  const names = classic ? ["rocks", "rocks-far"] : ["rocks"];
  const groups = Array.from({ length: 6 }, (_, part) =>
    names.map((name) => ({
      row: site.add("rock", art.mesh(name, part), []),
      count: 0,
      changed: false,
    })),
  );
  const all = groups.flat(),
    stones = distribution(groups, shelf);
  stats.rocks = stones.length;
  if (!classic) {
    for (const { instance, levels } of stones) levels[0].row.instances.push(instance);
    return () => {};
  }
  let lastX = Infinity,
    lastY = Infinity,
    lastZ = Infinity;
  return ([x, y, z]) => {
    if (x === lastX && y === lastY && z === lastZ) return;
    lastX = x;
    lastY = y;
    lastZ = z;
    for (const level of all) level.count = 0;
    stats.nearRocks = stats.farRocks = 0;
    for (const item of stones) {
      const m = item.instance.model;
      const distance = (x - m[12]) ** 2 + (y - m[13]) ** 2 + (z - m[14]) ** 2;
      if (distance > item.far2) continue;
      if (distance <= item.near2) {
        push(item.levels[0], item.instance);
        stats.nearRocks++;
      } else {
        push(item.levels[1], item.instance);
        stats.farRocks++;
      }
    }
    for (const level of all) {
      const { row, count } = level;
      if (level.changed || count !== row.instances.length) {
        row.instances.length = count;
        row.revision++;
        level.changed = false;
      }
    }
  };
}
