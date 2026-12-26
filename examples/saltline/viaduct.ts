import { surface, transform, type Vec3 } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import { mount, SetBuilder } from "./build.ts";
import { smooth } from "./islands.ts";
import { bridge, road, trackPosition } from "./road.ts";

export const pylons = [532, 760] as const;
const pearl: Vec3 = [0.795, 0.813, 0.774],
  graphite: Vec3 = [0.071, 0.118, 0.139],
  vermilion: Vec3 = [0.82, 0.077, 0.021],
  steel: Vec3 = [0.296, 0.326, 0.334],
  cloud: Vec3 = [0.535, 0.524, 0.461];
type Parts = ReturnType<SetBuilder["solids"]>;
type Stay = { mast: number; side: number; d: number; h: number; anchor: Vec3; eye: Vec3 };

export function leg(h: number) {
  const arch = smooth(4, 65, h);
  const lane = 11.18 + 1.04 * smooth(0, -20, h) - 9.87 * arch;
  const radius = 1.94 - 1.04 * smooth(-4, 59, h) + 0.38 * smooth(-4, -21, h);
  return { lane, radius, depth: 2.35 - 0.94 * arch };
}

export function stayLayout() {
  const result: Stay[] = [];
  for (const mast of pylons)
    for (const side of [-1, 1])
      for (const dir of [-1, 1]) {
        const inner = (mast === pylons[0]) === (dir === 1);
        const count = inner ? 19 : 13;
        for (let i = 0; i < count; i++) {
          const scale = i / (count - 1);
          const h = 20 + 46 * scale;
          const d = mast + dir * (11 + (inner ? 100 : 48) * scale);
          const eye = trackPosition(mast, side * leg(h).lane, h);
          result.push({ mast, side, d, h, eye, anchor: trackPosition(d, side * 10.18, 0.17) });
        }
      }
  return result;
}

function section(mast: number, side: number, h: number, across: number, along: number): Vec3 {
  const { lane, radius, depth } = leg(h);
  const [x, y, z] = trackPosition(mast, side * lane + across * radius, h);
  const yaw = road(mast).yaw;
  return [x + along * depth * Math.sin(yaw), y, z + along * depth * Math.cos(yaw)];
}
const profile = [
  [-0.64, 1],
  [0.64, 1],
  [0.85, 0.94],
  [1, 0.72],
  [1, -0.72],
  [0.85, -0.94],
  [0.64, -1],
  [-0.64, -1],
  [-0.85, -0.94],
  [-1, -0.72],
  [-1, 0.72],
  [-0.85, 0.94],
  [-0.64, 1],
];
export function sculpt(mast: number, side: number) {
  return surface(
    12,
    92,
    (u, v) => {
      const [a, b] = profile[Math.round(u * 12)];
      return section(mast, side, v * 92 - 22, a, b);
    },
    (_, v) => {
      const tone = 0.69 + 0.31 * smooth(0.02, 0.63, v);
      return [tone, tone, tone, 0.66 + 0.34 * smooth(0, 0.31, v)];
    },
  );
}

function pillars(kit: SetBuilder, parts: Parts, mast: number) {
  const { solid, bar, pipe } = parts;
  const { y, yaw } = road(mast);
  const center = trackPosition(mast, 0, 1 - y);
  solid(transform(center, [0, yaw, 0], [31, 7.8, 10.2]), cloud);
  solid(transform(trackPosition(mast, 0, 4.85 - y), [0, yaw, 0], [31.5, 0.78, 10.6]), pearl);
  for (const side of [-1, 1]) {
    const water = (lane: number, h: number) => trackPosition(mast, lane * side, h - y);
    pipe(water(12.75, -3), water(12.75, 5), 10.7, cloud, 0.92, 0.02);
    pipe(water(12.75, 3.65), water(12.75, 4.15), 10.82, vermilion);
    pipe(water(12.75, 1.5), water(12.75, 1.83), 10.85, graphite);
    kit.add(
      sculpt(mast, side),
      { surface: "stone", occluder: true },
      { model: transform(), tint: pearl, roughness: 0.76 },
    );
    for (let i = -8; i < 35; i++) {
      const a = i * 2,
        b = a + 2;
      for (const along of [-1, 1]) {
        bar(
          section(mast, side, a, 0, along),
          section(mast, side, b, 0, along),
          0.48,
          graphite,
          0.21,
        );
        bar(
          section(mast, side, a, 0.4, along),
          section(mast, side, b, 0.4, along),
          0.12,
          vermilion,
          0.18,
        );
      }
      bar(section(mast, side, a, side, 0), section(mast, side, b, side, 0), 0.27, vermilion, 0.53);
    }
    for (const h of [10, 13.2, 30, 52, 65, 70]) {
      const { lane, radius, depth } = leg(h);
      const model = transform(
        trackPosition(mast, lane * side, h),
        [0, yaw, 0],
        [radius * 2 + 0.36, h === 10 ? 1.1 : 0.47, depth * 2 + 0.34],
      );
      solid(model, h > 65 ? vermilion : pearl);
    }
    const point = (h: number) => trackPosition(mast, side * 1.31, h);
    pipe(point(70), point(72), 0.105, graphite);
    solid(transform(point(72), [0, yaw, 0], [0.37, 0.45, 0.37]), vermilion, 0.23, 0.18, 3);
    bar(
      trackPosition(mast, side * leg(9).lane, 9),
      trackPosition(mast, side * 6.3, 14),
      0.66,
      pearl,
      1.22,
      0.72,
      0.05,
    );
  }
  for (const h of [-3, 13.36, 14, 32, 51.86, 66.37, 69.16]) {
    const width = 2 * leg(h).lane;
    const size: Vec3 = [width, h === 13.36 ? 0.36 : 1.1, h === 13.36 ? 1.23 : 1.05];
    solid(transform(trackPosition(mast, 0, h), [0, yaw, 0], size), h === 13.36 ? vermilion : pearl);
  }
}

function point(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
}
function stays(parts: Parts) {
  const { solid, pipe } = parts;
  for (const [i, { anchor, eye, d, side }] of stayLayout().entries()) {
    const warm = i % 4 === 0;
    const length = Math.hypot(eye[0] - anchor[0], eye[1] - anchor[1], eye[2] - anchor[2]);
    pipe(anchor, eye, 0.178, warm ? vermilion : pearl, 0.39, 0.21);
    pipe(anchor, point(anchor, eye, 3.51 / length), 0.35, graphite);
    pipe(point(anchor, eye, 3.07 / length), point(anchor, eye, 3.36 / length), 0.37, vermilion);
    pipe(point(anchor, eye, 1 - 4 / length), eye, 0.33, steel);
    solid(mount(d, side * 10.18, 0.33, [0.98, 0.55, 1.82]), pearl);
    solid(mount(d, side * 10.18, 0.097, [1.13, 0.165, 2.05]), graphite);
  }
}

function deck(parts: Parts) {
  const { solid, bar, pipe } = parts;
  for (let d = bridge[0] - 4; d < bridge[1] + 4; d += 4) {
    const m = d + 2;
    solid(mount(m, 0, -0.67, [22.8, 1.23, 4.05]), cloud);
    solid(mount(m, 0, -1.53, [17.4, 0.48, 4.05]), graphite);
    if (d % 8 === 2) solid(mount(d, 0, -1.51, [20.54, 0.87, 0.53]), steel);
    for (const side of [-1, 1]) {
      const at = (d: number, x: number, h: number) => trackPosition(d, x * side, h);
      solid(mount(m, 8.97 * side, 0.022, [1.71, 0.18, 4.04]), steel);
      solid(mount(m, 11.35 * side, -0.2, [0.55, 0.66, 4.03]), pearl);
      solid(mount(m, 11.43 * side, -0.65, [0.43, 0.27, 4.03]), vermilion);
      solid(mount(d, 11.33 * side, 0.66, [0.094, 1.4, 0.173]), graphite);
      bar(at(d, 11.33, 1.32), at(d + 4.03, 11.33, 1.32), 0.092, pearl);
      for (const h of [0.45, 0.79, 1.12])
        pipe(at(d, 11.33, h), at(d + 4.03, 11.33, h), 0.051, steel);
      if ((d - bridge[0]) % 24 !== 8) continue;
      const top = at(d, 9.1, 7.34),
        lamp = at(d, 6.44, 8.076);
      pipe(at(d, 9.1, 0.1), top, 0.135, graphite);
      pipe(at(d, 9.1, 0.1), at(d, 9.1, 1.06), 0.27, steel);
      pipe(at(d, 9.1, 1.09), at(d, 9.1, 1.32), 0.19, vermilion);
      pipe(top, lamp, 0.106, graphite);
      pipe(at(d, 9.1, 6.59), at(d, 7.52, 7.78), 0.073, steel);
      solid(mount(d, 6.44 * side, 8.052, [0.98, 0.18, 0.39]), graphite);
      solid(
        mount(d, 6.44 * side, 7.963, [0.84, 0.078, 0.32]),
        [0.94, 0.79, 0.46],
        0.27,
        0.11,
        1.52,
      );
    }
  }
}

export function createViaduct(renderer: Renderer) {
  const kit = new SetBuilder(renderer);
  try {
    const parts = kit.solids();
    for (const mast of pylons) pillars(kit, parts, mast);
    stays(parts);
    deck(parts);
    return kit;
  } catch (error) {
    kit.destroy();
    throw error;
  }
}
