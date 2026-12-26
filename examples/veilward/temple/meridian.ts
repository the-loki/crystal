import { surface, type Vec2, type Vec3 } from "@crystal/geometry";
import { courts } from "./ground.ts";
import { mapStone, type Site } from "./kit.ts";
import {
  alloy,
  amber,
  chalk,
  copper,
  dark,
  Mason,
  oldGold,
  patina,
  plate,
  radial,
  random,
  rock,
  silt,
} from "./masonry.ts";

const depth = 65.26;
const center = courts[1].z;

function steps(stone: Mason, bronze: Mason, side: number) {
  const rng = random(7281 + side);
  for (let tier = 0; tier < 7; tier++) {
    const radius = 20.944 + tier * 0.531,
      y = 0.32 + 0.291 * tier;
    // Whole stone segments remain on the same angular grid at every tier.
    const first = Math.floor(rng(5, 9)),
      n = Math.floor(rng(31, 37));
    const at = (u: number, h: number, d: number) =>
      radial(radius + d, h, side * (first + n * (side > 0 ? 1 - u : u)) * 0.043, center);
    stone.add(surface(n, 1, (u, v) => at(u, y, v * 0.531), tier % 2 ? rock : silt));
    stone.add(surface(n, 1, (u, v) => at(u, y * v, 0), chalk));
    for (const edge of [0, 1])
      stone.add(surface(1, 1, (u, v) => at(edge, y * v, 0.531 * (edge ? u : 1 - u)), rock));
    if (tier % 3 === 1) bronze.trace((u) => at(u, y - 0.119, -0.014), 0.047, alloy, n, 5);
  }
}

function pedestal(stone: Mason, bronze: Mason, side: number) {
  const p = (y: number): Vec3 => [side * 20.84, y, depth];
  stone.drum(p(-10.073), 2.11, 23.79, silt, 2.283, 10);
  stone.drum(p(1.86), 2.51, 0.611, chalk, 2.127, 10);
  stone.drum(p(2.56), 2.133, 0.859, rock, 1.941, 10);
  stone.drum(p(3.041), 2.36, 0.454, chalk, 2.364, 10);
  bronze.drum(p(2.773), 2.12, 0.121, copper, 2.177, 10);
  bronze.halo(p(3.211), 2.348, 0.076, alloy, [0, 0, 0], 10);
}

// The two sides of a shattered meridian stop at different heights. Each
// interlocking wedge is cut to the angle of the next radial joint.
function rib(site: Site, stone: Mason, bronze: Mason, side: number) {
  const blocks = new Mason(),
    gilt = new Mason(),
    rng = random(side + 857);
  const count = side > 0 ? 8 : 12,
    beat = 0.091;
  const point = (r: number, a: number): Vec2 => [side * r * Math.cos(a), 2.73 + r * Math.sin(a)];
  const tip = (r: number, a: number, z: number): Vec3 => [...point(r, a), z];
  for (let j = 0; j < count; j++) {
    const a = j * beat + 0.00064,
      b = (j + 1) * beat - 0.00064;
    const outer = 21.93 + rng(-0.11, 0.081);
    const inner = 19.66 + rng(-0.11, 0.11);
    const lip = rng(1.023, 1.148);
    const outline = [point(inner, a), point(outer, a), point(outer, b), point(inner, b)];
    plate(blocks, outline, lip, 2 * lip, j % 3 ? rock : silt, chalk, 0.084);
    const m = (a + b) * 0.5;
    const x = 20.79;
    plate(
      gilt,
      [point(19.92, m), point(x, b - 0.009), point(21.71, m), point(x, a + 0.009)],
      lip + 0.069,
      0.19,
      patina,
      copper,
    );
    plate(
      gilt,
      [point(20.467, m), point(x, m + 0.014), point(21.06, m), point(x, m - 0.014)],
      lip + 0.182,
      0.203,
      j % 3 ? copper : oldGold,
    );
    if (j % 3 === 2) {
      const [u, h] = point(21.716, m);
      site.plants.push({ kind: "ivy", position: [-u, h, depth - lip], height: rng(1.688, 4.29) });
    }
  }
  for (const r of [19.66, 21.86]) {
    const sweep = beat * (count - 0.054);
    gilt.trace((t) => tip(r, t * sweep, 0.986), 0.154, dark, count * 3);
    gilt.trace((t) => tip(r, t * sweep, 1.144), 0.059, oldGold, count * 3);
    gilt.trace((t) => tip(r, t * sweep, -1.059), 0.12, copper, count * 3);
  }
  const end = count * beat;
  for (let i = 0; i < 4; i++) {
    const r = 19.71 + i * 0.519;
    const fracture = rng(0.035, 0.122);
    plate(
      blocks,
      [
        point(r, end),
        point(r + 0.508, end),
        point(r + 0.481, end + 0.026),
        point(r + 0.096, end + fracture),
      ],
      0.971 - rng(0, 0.223),
      1.742,
      rock,
      silt,
    );
  }
  const hook = tip(19.77, end - 0.054, 1.073);
  const [x, h] = hook;
  gilt.wire([hook, [x, h - 1.627, 1.184], [x, h - 3.18, 1.123]], 0.046, alloy);
  for (let j = 0; j < 5; j++) {
    gilt.drum([x, h - 0.64 - 0.48 * j, 1.158], 0.126, 0.208, copper, 0.089, 7);
  }
  gilt.halo([x, h - 3.79, 1.147], 0.65, 0.063, oldGold, [Math.PI / 2, 0, 0], 19);
  gilt.drum([x, h - 3.724, 1.147], 0.136, 1.197, amber, 0.061, 7);
  const turn: Vec3 = [0, Math.PI, 0];
  stone.add(blocks.finish(), [0, 0, depth], turn);
  bronze.add(gilt.finish(), [0, 0, depth], turn);
}

function steles(stone: Mason, bronze: Mason, side: number) {
  for (const [theta, height] of [
    [0.593, 3.78],
    [1.233, side > 0 ? 4.72 : 6.61],
    [1.413, 3.78],
    [1.598, 5.11],
  ]) {
    const at = (h: number, offset = 0) => radial(22.961 + offset, h, side * theta, center);
    const turn: Vec3 = [0, theta * side, 0];
    stone.block(at(0.5 * height), [1.364, height, 1.427], rock, 0.071, turn);
    stone.block(at(height - 0.35), [1.577, 0.343, 1.571], silt, 0.077, turn);
    stone.block(at(height + 0.082), [1.326, 0.446, 1.353], chalk, 0.066, turn);
    bronze.block(at(height - 1.219, -0.728), [0.437, 1.269, 0.133], patina, 0, turn);
    bronze.block(at(height - 1.136, -0.809), [0.056, 0.873, 0.048], amber, 0, turn);
    bronze.block(at(height - 0.543), [1.478, 0.091, 1.524], oldGold, 0, turn);
  }
}

export function meridian(site: Site) {
  const stone = new Mason(),
    bronze = new Mason();
  for (const side of [-1, 1]) {
    steps(stone, bronze, side);
    pedestal(stone, bronze, side);
    steles(stone, bronze, side);
    rib(site, stone, bronze, side);
  }
  site.add("blocks", mapStone(stone.finish(), 3.143));
  site.add("bronze", bronze.finish());
}
