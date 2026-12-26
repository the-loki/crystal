import { type MeshData, merge, surface, transform, type Vec3 } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { mount, SetBuilder } from "./build.ts";
import { bridgeDeck, microfacetWidth, repairs, runoff, wheelWear } from "./pavement.ts";
import { bridge, halfWidth, laneWidth, roadEnd, roadStart, trackPosition } from "./road.ts";
import { roadEdge } from "./road-edge.ts";
import { roadPaint } from "./road-paint.ts";

function aggregateTint(d: number): Vec3 {
  if (d < 198) return [1.04, 1.015, 0.965];
  if (d < bridge[0]) return [0.805, 0.9, 1.01];
  if (d <= bridge[1]) return [1.19, 1.365, 1.55];
  if (d < 1138) return [1.14, 1.08, 0.99];
  if (d < 1396) return [0.75, 0.845, 0.954];
  return [0.93, 1.022, 1.08];
}

function aggregate(d: number, lane: number): Vec3 {
  const tint = aggregateTint(d);
  const fade = 1 + 0.073 * Math.sin(0.173 * d + lane) + 0.058 * Math.cos(0.062 * d - 1.52 * lane);
  return [tint[0] * fade, tint[1] * fade, tint[2] * fade] as const;
}

export function roadPanel(start: number, end: number, width = halfWidth): MeshData {
  const length = end - start;
  const mesh = surface(
    length,
    6,
    (u, v) => trackPosition(start + u * length, (2 * v - 1) * width),
    (u, v) => aggregate(start + u * length, (2 * v - 1) * width),
  );
  const { vertices } = mesh;
  for (let i = 0; i < vertices.length; i += 12) {
    const d = start + vertices[i + 6] * length;
    const lane = width * (2 * vertices[i + 7] - 1);
    vertices[i + 6] = lane / laneWidth;
    vertices[i + 7] = -d / laneWidth;
  }
  return mesh;
}

type Section = readonly [offset: number, height: number, value: number];
function folded(start: number, end: number, side: number, profile: Section[], axis: 0 | 1) {
  const length = end - start;
  const parts = profile.slice(1).map((point, index) => {
    const previous = profile[index];
    const edge = (v: number) => ((side > 0 ? v : 1 - v) ? point : previous);
    const mesh = surface(
      length,
      1,
      (u, v) => {
        const [x, h] = edge(v);
        return trackPosition(start + u * length, side * x, h);
      },
      (_, v) => {
        const k = edge(v)[2];
        return [k, k, k, Math.min(1, k * 2.2)];
      },
    );
    const { vertices } = mesh;
    for (let i = 0; i < vertices.length; i += 12) {
      vertices[i + 6] = start + vertices[i + 6] * length;
      vertices[i + 7] = edge(vertices[i + 7])[axis];
    }
    return { mesh };
  });
  return merge(parts);
}
const shoulder: Section[] = [
  [7.2, 0, 0.68],
  [7.246, 0.012, 0.74],
  [7.51, 0.047, 0.91],
  [7.59, 0.061, 0.97],
  [7.634, 0.053, 0.65],
  [7.657, 0.014, 0.46],
  [7.672, 0.007, 0.54],
  [7.86, 0.007, 0.54],
  [7.9, 0.025, 0.31],
  [7.92, 0.055, 0.41],
  [7.92, 0.19, 0.55],
  [7.96, 0.22, 0.73],
  [8.37, 0.22, 0.58],
  [8.37, -0.35, 0.25],
];
const guard: Section[] = [
  [8.01, 0.415, 0.45],
  [7.89, 0.448, 0.75],
  [7.87, 0.488, 0.88],
  [7.994, 0.562, 0.62],
  [7.995, 0.605, 0.72],
  [7.87, 0.666, 0.84],
  [7.877, 0.72, 0.99],
  [8.035, 0.774, 0.85],
  [8.078, 0.76, 0.68],
];
export function* circuitGeometry() {
  for (let d = roadStart; d < roadEnd; d += 200) {
    yield { variant: 1, mesh: roadPanel(d, d + 200, shoulder[0][0]) };
    for (const [i, section] of [shoulder, guard].entries()) {
      const mesh = merge(
        [-1, 1].map((side) => ({ mesh: folded(d, d + 200, side, section, i === 0 ? 0 : 1) })),
      );
      yield { variant: 2 + i, mesh };
    }
  }
}

function roadside(builder: SetBuilder) {
  const { solid, pipe } = builder.solids();
  for (let d = roadStart; d < roadEnd; d += 4) {
    for (const side of [-1, 1]) {
      const abscissa = side * 8.114;
      solid(mount(d, abscissa, 0.49, [0.14, 0.56, 0.125]), [0.14, 0.165, 0.19], 0.5, 0.72);
      solid(mount(d, side * 8.021, 0.583, [0.073, 0.178, 0.11]), [0.15, 0.17, 0.19], 0.38, 0.76);
      pipe(
        trackPosition(d, side * 7.958, 0.583),
        trackPosition(d, side * 8.01, 0.583),
        0.054,
        [0.24, 0.26, 0.27],
        0.31,
        0.85,
      );
      if (d % 12 === 0) {
        solid(mount(d, abscissa, 0.83, [0.078, 0.3, 0.079]), [0.15, 0.16, 0.16], 0.39, 0.53);
        solid(
          mount(d, abscissa, 0.899, [0.092, 0.087, 0.093]),
          side === 1 ? [0.87, 0.89, 0.93] : [1, 0.1, 0.006],
          0.18,
          0.04,
          0.72,
        );
      }
      if (d % 8 === 0) {
        solid(mount(d, 6.965 * side, 0.008, [0.099, 0.015, 0.149]), [0.11, 0.107, 0.095]);
        solid(
          mount(d, 6.965 * side, 0.019, [0.074, 0.012, 0.105]),
          [0.99, 0.87, 0.52],
          0.24,
          0.32,
          0.36,
        );
      }
      if (d > bridge[0] && d < bridge[1]) continue;
      if (d % 16 === 0) {
        solid(mount(d, side * 8.76, 0.527, [0.14, 1.13, 0.139]), [0.68, 0.64, 0.54]);
        solid(mount(d, side * 8.759, 0.88, [0.144, 0.31, 0.143]), [0.018, 0.022, 0.026]);
        solid(
          mount(d, side * 8.758, 0.895, [0.146, 0.116, 0.15]),
          [1, 0.53, 0.084],
          0.19,
          0.11,
          0.54,
        );
      }
    }
  }
}

export function createCircuit(renderer: Renderer, art: Library) {
  const builder = new SetBuilder(renderer);
  try {
    const asphalt = art.surface("asphalt", { variant: 1, normalScale: 0.94 });
    const materials = [
      {},
      asphalt,
      { pbr: builder.material({ variant: 2 }) },
      { pbr: builder.material({ variant: 3 }) },
    ];
    for (const { mesh, variant } of circuitGeometry()) {
      builder.add(
        mesh,
        { ...materials[variant], surface: "custom", castShadow: variant !== 1 },
        {
          model: transform(),
          roughness: variant === 3 ? 0.365 : 0.82,
          metallic: variant === 3 ? 0.72 : 0,
        },
      );
    }
    roadside(builder);
    return builder;
  } catch (e) {
    builder.destroy();
    throw e;
  }
}

export const circuitSurfaceWGSL = /* wgsl */ `
{
 let variant=materialVariant();
 if(variant==1u){
   let lane=uv.x*${laneWidth};
   let d=uv.y*(-${laneWidth});
   let x=abs(lane);
   let aa=max(uvWidth.x*${laneWidth}*.59,.002);
   let blur=max(uvWidth.y*${laneWidth}*.58,.001);
   let salt=mix(noise(uv*8.2),.5,smoothstep(.12,.37,max(aa,blur)));
   let coarse=smoothstep(.069,.218,max(aa,blur*.51));
   let grains=mix(noise(vec2f(3.63*lane,1.81*d)),.5,coarse);
   let close=1.-smoothstep(.018,.064,max(aa,blur*.63));
   let dust=noise(vec2f(13.33*lane,8.41*d));
   let gravel=(grains-.5)*.53+(dust-.5)*close*.26;
   let sand=clamp(.5+(dot(s.albedo,vec3f(.27,.53,.2))-.017)*8.,.18,1.);
   let grain=saturate(salt*.32+sand*.75);
   let weather=noise(vec2f(lane*1.95,d*.24));
   s.albedo*=vec3f(1.57,1.84,2.15)*(.72+noise(uv*.33)*.52+gravel);
   s.albedo+=vec3f(.012,.014,.017)*grain*(1.+gravel);
   ${wheelWear}
   let rim=smoothstep(6.08,7.32,x);
   s.albedo=mix(s.albedo,vec3f(.156,.134,.114)*(.45+.61*grain),rim*.56);
   s.occlusion*=1.-smoothstep(7.16,8.,x)*.48;
   ${repairs}
   ${roadPaint}
   ${runoff}
   ${bridgeDeck}
   ${microfacetWidth}
   return s;
 }
 ${roadEdge}
}
`;
