import {
  box,
  type MeshData,
  type MeshPart,
  merge,
  multiply,
  surface,
  transform,
  transformPoint,
  tube,
  type Vec3,
} from "@crystal/geometry";
import type { PointLight } from "@crystal/lights";
import type { Renderer } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { mount, SetBuilder } from "./build.ts";
import { smooth } from "./islands.ts";
import { trackPosition } from "./road.ts";

export const gallery = { start: 1180, end: 1348, span: 12 };
const { start, end, span } = gallery;
const limestone: Vec3 = [0.62, 0.521, 0.389],
  white: Vec3 = [0.716, 0.68, 0.587],
  metal: Vec3 = [0.052, 0.079, 0.086],
  brass: Vec3 = [0.445, 0.232, 0.071],
  coral: Vec3 = [0.71, 0.062, 0.018];
type Parts = ReturnType<SetBuilder["solids"]> & {
  stone: MeshPart[];
  metal: MeshPart[];
  block: MeshData;
};

function channel(d: number, angle: number, offset = 0): Vec3 {
  return trackPosition(
    d,
    (10.15 + offset) * Math.cos(angle),
    6.42 + (4.06 + offset) * Math.sin(angle),
  );
}

function panel(mesh: MeshData, w: number, h: number) {
  const a = mesh.vertices;
  for (let i = 0; i < a.length; i += 12) {
    a[i + 6] *= w;
    a[i + 7] *= h;
  }
  return { mesh };
}

export function vault(d: number) {
  const parts = [
    panel(
      surface(
        8,
        32,
        (u, v) => channel(d + u * span, v * Math.PI, 0),
        (_, v) => [0.84, 0.776, 0.673, 0.48 + 0.29 * Math.sin(v * Math.PI)],
      ),
      3,
      5.04,
    ),
    panel(
      surface(
        8,
        14,
        (u, v) => trackPosition(d + u * span, 10.12, v * 13 - 2),
        (_, v) => [1, 1, 1, 0.36 + 0.64 * Math.sin(v * Math.PI)],
      ),
      2.97,
      3.04,
    ),
    panel(
      surface(8, 6, (u, v) => trackPosition(d + u * span, -11.47 + 26.1 * v, 11.26)),
      3.07,
      5.7,
    ),
    panel(
      surface(8, 2, (u, v) => trackPosition(d + u * span, -11.37, 7.51 + v * 3.75)),
      3,
      1,
    ),
  ];
  return merge(parts);
}

const radius = 5.16;
function curve(d: number, u: number, lane: number, offset = 0) {
  const angle = u * Math.PI;
  return trackPosition(
    d + span / 2 - (radius + offset) * Math.cos(angle),
    lane,
    3.12 + (4.34 + offset) * Math.sin(angle),
  );
}

export function arcade(d: number) {
  const margin = span / 2 - radius;
  const parts = [
    ...[d + margin, d + span].map((end) =>
      panel(
        surface(1, 3, (u, v) => trackPosition(end - u * margin, -9.87, 3.12 + 7.8 * v)),
        0.23,
        1.48,
      ),
    ),
    panel(
      surface(32, 3, (u, v) => {
        const [x, y, z] = curve(d, 1 - u, -9.87);
        const h = 3.12 + Math.sin(Math.PI * u) * 4.34;
        return [x, y + (10.92 - h) * v, z];
      }),
      2.84,
      1.48,
    ),
    panel(
      surface(32, 2, (u, v) => curve(d, 1 - u, -9.87 - v * 1.52)),
      3.4,
      0.45,
    ),
  ];
  return merge(parts);
}

const panelHeight = 1.77;
function pierFrame(d: number, side: number) {
  return mount(d, side * 10.39, panelHeight);
}
export function galleryPier(d: number, side: number) {
  // All reliefs use one frame so a bend cannot turn a stripe through its backing.
  const frame = pierFrame(d, side);
  const block = (y: number, z: number, size: Vec3, x = 0) =>
    multiply(frame, transform([x, y - panelHeight, z], [0, 0, 0], size));
  const shaft = block(3.42, 0, [1.82, 9.88, 1.76]);
  const collars = [
    [0.37, 0.96, 2.26],
    [1.25, 0.42, 1.965],
    [2.95, 0.35, 2.14],
    [3.24, 0.137, 2.26],
    [5.88, 0.7, 2.16],
    [6.35, 0.24, 2.46],
  ].map(([y, h, r]) => block(y, 0, [r, h, r]));
  const stripes =
    d === start || d === end
      ? []
      : Array.from({ length: 6 }, (_, i) => block(1.08 + i * 0.28, -0.965, [1.735, 0.272, 0.22]));
  const rails = [-0.69, 0.69].map((z) => ({
    bottom: transformPoint(frame, [-side * 0.854, 1.4 - panelHeight, z]),
    top: transformPoint(frame, [-side * 0.854, 5.68 - panelHeight, z]),
  }));
  const bracket = block(2.12, 0, [0.2, 0.92, 0.46], -side * 0.99);
  const lens = block(2.12, 0, [0.112, 0.61, 0.244], -side * 1.11);
  return { shaft, collars, stripes, rails, bracket, lens };
}

function trim(parts: Parts, d: number) {
  const { solid, pipe } = parts;
  for (const sign of [-1, 1]) {
    const { shaft, collars, stripes, rails, bracket, lens } = galleryPier(d, sign);
    // Keep intersecting stonework in fixed index order across GPU instance compaction.
    parts.stone.push({ mesh: parts.block, model: shaft, color: limestone });
    for (const model of collars) parts.stone.push({ mesh: parts.block, model, color: white });
    for (const { bottom, top } of rails) pipe(bottom, top, 0.274, white);
    parts.metal.push({ mesh: parts.block, model: bracket, color: metal });
    solid(lens, [1, 0.48, 0.108], 0.36, 0, 3.04);
    for (const [i, stripe] of stripes.entries())
      solid(stripe, i % 2 ? coral : white, 0.39, 0.015, 0.028);
  }
}

// Adjacent stones share a cross-section. Only the ends buried in the piers are open.
function course(
  steps: number,
  section: (u: number) => Vec3[],
  tint: (i: number, edge: number) => Vec3,
) {
  const panels = [];
  const rows = Array.from({ length: steps + 1 }, (_, i) => section(i / steps));
  const edges = rows[0].length;
  for (let edge = 0; edge < edges; edge++) {
    for (let first = 0; first < steps; ) {
      const color = tint(first, edge);
      let last = first + 1;
      while (last < steps && tint(last, edge) === color) last++;
      const count = last - first;
      const mesh = surface(
        count,
        1,
        (u, v) => rows[first + Math.round(u * count)][(edge + v) % edges],
        color,
      );
      panels.push({ mesh });
      first = last;
    }
  }
  return merge(panels);
}

function windowRim(d: number) {
  return course(
    23,
    (u) => {
      const at = (r: number, lane: number) => curve(d, u, lane, r);
      return [
        at(0.47, -9.97),
        at(0.47, -9.68),
        at(0.37, -9.68),
        at(0.37, -9.62),
        at(-0.045, -9.62),
        at(-0.045, -9.97),
      ];
    },
    (i, edge) => (edge < 3 || i % 4 === 0 ? white : limestone),
  );
}

function rib(d: number, inlay = false) {
  const width = inlay ? 0.095 : 0.188;
  const inner = inlay ? -0.445 : -0.32;
  const outer = inlay ? -0.28 : 0.04;
  return course(
    34,
    (u) => {
      const angle = Math.PI * u;
      const at = (r: number, z: number) => channel(d + z, angle, r);
      return [at(inner, -width), at(outer, -width), at(outer, width), at(inner, width)];
    },
    (i) => (inlay ? (i % 3 === 0 ? metal : brass) : i % 5 === 0 ? white : limestone),
  );
}

export function galleryMouldings(d: number) {
  const pieces = [{ mesh: rib(d) }];
  if (d === start || d === end) pieces.push({ mesh: rib(d - 0.44) }, { mesh: rib(d + 0.44) });
  if (d < end) pieces.push({ mesh: windowRim(d) });
  return { stone: merge(pieces), inlay: rib(d, true) };
}

export function portalPlaque(d: number, side: number) {
  // The stripe relief follows the same grade and crossfall as the stone backing.
  const frame = pierFrame(d, side);
  const front = d === start ? -1 : 1;
  const base = multiply(frame, transform([0, 0, front * 0.92], [0, 0, 0], [1.88, 1.94, 0.4]));
  const stripes = Array.from({ length: 7 }, (_, i) =>
    multiply(
      frame,
      transform([0, (i - 3) * 0.2, front * 1.12], [0, 0, side * 0.179], [1.76, 0.161, 0.06]),
    ),
  );
  return { base, stripes };
}

function portal(kit: SetBuilder, parts: Parts, d: number) {
  const { solid } = parts;
  const a = surface(42, 4, (u, v) => {
    const theta = (d === start ? u : 1 - u) * Math.PI;
    const [x, y, z] = channel(d, theta, 0);
    return [x, y + v * (4.85 - 4.06 * Math.sin(theta)), z];
  });
  kit.add(a, { surface: "stone" }, { model: transform(), tint: limestone, roughness: 0.82 });
  for (const [height, depth] of [
    [11.47, 0.51],
    [11.9, 0.39],
    [12.31, 0.26],
  ]) {
    solid(mount(d, 0, height, [24.5, depth, 1.28]), white);
  }
  for (let i = 0; i < 33; i++) {
    solid(mount(d, (i - 16) * 0.744, 10.92, [0.45, 0.58, 0.87]), white);
  }
  for (const side of [-1, 1]) {
    solid(mount(d, side * 10.58, 9.28, [2.4, 4.36, 2.12]), limestone);
    solid(mount(d, side * 10.62, 11.16, [2.72, 0.62, 2.56]), white);
    const { base, stripes } = portalPlaque(d, side);
    parts.stone.push({ mesh: parts.block, model: base, color: white });
    for (const [i, m] of stripes.entries()) solid(m, i % 2 === 0 ? white : coral, 0.48, 0.35);
  }
}

function fittings(parts: Parts, d: number) {
  const { solid, pipe, bar } = parts;
  for (let i = 0; i < 4; i++) {
    const from = d + 3 * i;
    bar(
      trackPosition(from, -11.38, 8.25),
      trackPosition(from, -11.38, 10.73),
      0.179,
      limestone,
      0.11,
    );
    for (const lane of [-5.6, 5.6]) {
      const h = 9.18;
      pipe(trackPosition(from, lane, h), trackPosition(from, lane, 10.08), 0.059, metal);
    }
    solid(mount(from, 9.32, 4.89, [0.173, 1.22, 0.22]), brass);
  }
  for (const lane of [-5.6, 5.6]) {
    parts.metal.push({
      mesh: parts.block,
      model: mount(d + 6, lane, 9.051, [0.65, 0.256, 3.71]),
      color: metal,
    });
    for (const shift of [-0.16, 0.16])
      solid(
        mount(d + 6, lane + shift, 8.92, [0.222, 0.109, 3.53]),
        [1, 0.69, 0.34],
        0.26,
        0.04,
        4.84,
      );
  }
}

function beam(lane: number, height: number, width: number, depth: number, color: Vec3) {
  const corner = (d: number, x: number, y: number) =>
    trackPosition(d, lane + (x - 0.5) * width, height + (0.5 - y) * depth);
  const sides = course(
    (end - start) / 3,
    (u) => {
      const d = start + (end - start) * u;
      return [corner(d, 0, 0), corner(d, 1, 0), corner(d, 1, 1), corner(d, 0, 1)];
    },
    () => color,
  );
  return merge([
    { mesh: sides },
    { mesh: surface(1, 1, (x, y) => corner(start, x, y), color) },
    { mesh: surface(1, 1, (x, y) => corner(end, 1 - x, y), color) },
  ]);
}

function conduits(parts: Parts) {
  for (const [height, depth] of [
    [8.25, 0.32],
    [10.73, 0.32],
    [11.51, 0.54],
  ]) {
    parts.stone.push({ mesh: beam(-11.38, height, 0.24, depth, white) });
  }
  const rail = (lane: number, height: number, radius: number, color: Vec3) => {
    const path = Array.from({ length: (end - start) / 3 + 1 }, (_, i) =>
      trackPosition(start + 3 * i, lane, height),
    );
    parts.metal.push({ mesh: tube(path, radius, 12, color) });
  };
  for (const h of [1.2, 4.5, 4.85, 5.15]) rail(9.349, h, h > 4.6 ? 0.065 : 0.046, metal);
  for (const lane of [-5.6, 5.6]) {
    for (const shift of [-0.18, 0.18]) rail(lane + shift, 9.18, 0.0345, brass);
    parts.metal.push({ mesh: beam(lane, 9.18, 0.27, 0.18, metal) });
  }
}

export function galleryLights(distance: number) {
  const lights: PointLight[] = [];
  for (let d = start + 6; d < end; d += span) {
    const fade = smooth(36, 23, Math.abs(d - distance));
    if (fade === 0) continue;
    for (const lane of [-5.6, 5.6]) {
      lights.push({
        type: "point",
        position: trackPosition(d, lane, 8.18),
        color: [1, 0.763, 0.522],
        intensity: 23 * fade,
        radius: 13.76,
      });
    }
  }
  return lights;
}

export function createGallery(renderer: Renderer, art: Library) {
  const kit = new SetBuilder(renderer);
  try {
    const wall = art.surface("strata", { normalScale: 0.48 });
    const parts: Parts = { ...kit.solids(), stone: [], metal: [], block: box() };
    const spans = [];
    conduits(parts);
    for (let d = start; d <= end; d += span) {
      trim(parts, d);
      const { stone, inlay } = galleryMouldings(d);
      parts.stone.push({ mesh: stone });
      parts.metal.push({ mesh: inlay });
      if (d === end) break;
      spans.push({ mesh: vault(d) }, { mesh: arcade(d) });
      fittings(parts, d);
    }

    kit.add(
      merge(spans),
      { ...wall, occluder: true },
      { model: transform(), tint: [1.14, 1.23, 1.31], roughness: 0.89 },
    );
    portal(kit, parts, start);
    portal(kit, parts, end);
    kit.add(merge(parts.stone), {}, { model: transform(), roughness: 0.83, metallic: 0.04 });
    kit.add(merge(parts.metal), {}, { model: transform(), roughness: 0.49, metallic: 0.61 });
    return kit;
  } catch (error) {
    kit.destroy();
    throw error;
  }
}
