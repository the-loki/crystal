import { type MeshData, merge, multiply, surface, transform, type Vec3 } from "@crystal/geometry";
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
type Parts = ReturnType<SetBuilder["solids"]>;

function channel(d: number, angle: number, lift: number): Vec3 {
  return trackPosition(d, 10.15 * Math.cos(angle), 6.42 + 4.06 * Math.sin(angle) + lift);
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

function curve(d: number, u: number, lane: number, dy = 0) {
  const angle = u * Math.PI;
  return trackPosition(d + 6 - 5.16 * Math.cos(angle), lane, 3.12 + 4.34 * Math.sin(angle) + dy);
}

export function arcade(d: number) {
  const parts = [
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

function trim(parts: Parts, d: number) {
  const { bar, solid, pipe } = parts;
  const portal = d === start || d === end;
  for (const sign of [-1, 1]) {
    const lane = sign * 10.39;
    solid(mount(d, lane, 3.42, [1.82, 9.88, 1.76]), limestone);
    for (const [y, h, r] of [
      [0.37, 0.96, 2.26],
      [1.25, 0.42, 1.965],
      [2.95, 0.35, 2.14],
      [3.24, 0.137, 2.26],
      [5.88, 0.7, 2.16],
      [6.35, 0.24, 2.46],
    ]) {
      solid(mount(d, lane, y, [r, h, r]), white);
    }
    for (const dz of [-0.69, 0.69]) {
      pipe(
        trackPosition(d + dz, lane - sign * 0.854, 1.46),
        trackPosition(d + dz, lane - sign * 0.854, 5.74),
        0.274,
        white,
      );
    }
    solid(mount(d, lane - sign * 1.025, 2.12, [0.19, 0.92, 0.46]), metal);
    solid(
      mount(d, lane - sign * 1.114, 2.12, [0.112, 0.61, 0.244]),
      [1, 0.48, 0.108],
      0.36,
      0,
      3.04,
    );
    if (!portal)
      for (let i = 0; i < 6; i++) {
        solid(
          mount(d - 0.969, lane, 1.08 + i * 0.28, [1.735, 0.274, 0.173]),
          i % 2 ? coral : white,
          0.39,
          0.015,
          0.028,
        );
      }
  }
  for (let i = 0; i < 34; i++) {
    const a = (i * Math.PI) / 34,
      b = ((i + 1) * Math.PI) / 34;
    for (const offset of portal ? [0, -0.44, 0.44] : [0]) {
      const height = offset ? -0.065 : -0.213;
      const part = i % 5 === 0 ? white : limestone;
      bar(
        channel(d + offset, a, height),
        channel(d + offset, b, height),
        0.376,
        part,
        0.36,
        0.83,
        0.04,
      );
    }
    bar(
      channel(d, a, -0.387),
      channel(d, b, -0.387),
      0.19,
      i % 3 === 0 ? metal : brass,
      0.116,
      0.49,
      0.61,
    );
  }
}

export function portalPlaque(d: number, side: number) {
  // The stripe relief follows the same grade and crossfall as the stone backing.
  const frame = mount(d, side * 10.39, 1.77);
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
    solid(base, white);
    for (const [i, m] of stripes.entries()) solid(m, i % 2 === 0 ? white : coral, 0.48, 0.35);
  }
}

function fittings(parts: Parts, d: number) {
  const { solid, pipe, bar } = parts;
  for (let i = 0; i < 23; i++) {
    const a = i / 23,
      b = (i + 1) / 23;
    bar(
      curve(d, a, -9.813, 0.17),
      curve(d, b, -9.813, 0.17),
      0.37,
      i % 4 ? limestone : white,
      0.42,
      0.86,
      0.03,
    );
    bar(curve(d, a, -9.743, 0.413), curve(d, b, -9.743, 0.413), 0.124, white);
  }
  for (let i = 0; i < 4; i++) {
    const from = d + 3 * i,
      to = from + 3;
    for (const y of [8.25, 10.73, 11.4, 11.62]) {
      bar(trackPosition(from, -11.38, y), trackPosition(to, -11.38, y), 0.24, white, 0.32);
    }
    bar(
      trackPosition(from, -11.38, 8.25),
      trackPosition(from, -11.38, 10.73),
      0.179,
      limestone,
      0.11,
    );
    for (const lane of [-5.6, 5.6]) {
      const h = 9.18;
      bar(trackPosition(from, lane, h), trackPosition(to, lane, h), 0.27, metal, 0.18);
      for (const j of [-1, 1]) {
        const x = lane + 0.18 * j;
        pipe(trackPosition(from, x, h), trackPosition(to, x, h), 0.069, brass);
      }
      pipe(trackPosition(from, lane, h), trackPosition(from, lane, 10.08), 0.059, metal);
    }
    for (const h of [1.2, 4.5, 4.85, 5.15])
      pipe(
        trackPosition(from, 9.349, h),
        trackPosition(to, 9.349, h),
        h > 4.6 ? 0.13 : 0.092,
        metal,
      );
    solid(mount(from, 9.32, 4.89, [0.173, 1.22, 0.22]), brass);
  }
  for (const lane of [-5.6, 5.6]) {
    solid(mount(d + 6, lane, 9.051, [0.65, 0.256, 3.71]), metal);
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
    const parts = kit.solids();
    const spans = [];
    for (let d = start; d < end; d += span) {
      spans.push({ mesh: vault(d) }, { mesh: arcade(d) });
      trim(parts, d);
      fittings(parts, d);
    }
    kit.add(
      merge(spans),
      { ...wall, occluder: true },
      { model: transform(), tint: [1.14, 1.23, 1.31], roughness: 0.89 },
    );
    trim(parts, end);
    portal(kit, parts, start);
    portal(kit, parts, end);
    return kit;
  } catch (error) {
    kit.destroy();
    throw error;
  }
}
