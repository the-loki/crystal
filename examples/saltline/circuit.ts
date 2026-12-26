import { type MeshData, merge, surface, transform } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import type { Library } from "@crystal/scenery";
import { mount, SetBuilder } from "./build.ts";
import { bridge, courseLength, halfWidth, roadEnd, roadStart, trackPosition } from "./road.ts";

const scale = 4.4;
export function roadPanel(start: number, end: number): MeshData {
  const length = end - start;
  const mesh = surface(length, 6, (u, v) =>
    trackPosition(start + u * length, (2 * v - 1) * halfWidth),
  );
  const { vertices } = mesh;
  for (let i = 0; i < vertices.length; i += 12) {
    const d = start + vertices[i + 6] * length;
    const lane = halfWidth * (2 * vertices[i + 7] - 1);
    vertices[i + 6] = lane / scale;
    vertices[i + 7] = -d / scale;
  }
  return mesh;
}

type Section = readonly [number, number, number];
function folded(start: number, end: number, side: number, profile: Section[]) {
  const length = end - start;
  const parts = profile.slice(1).map(([x, h, b], index) => {
    const [px, ph, pb] = profile[index];
    const mesh = surface(
      length,
      1,
      (u, v) => {
        const outer = side > 0 ? v : 1 - v;
        return trackPosition(start + u * length, side * (outer ? x : px), outer ? h : ph);
      },
      (_, v) => {
        const k = (side > 0 ? v : 1 - v) ? b : pb;
        return [k, k, k, Math.min(1, k * 2.2)];
      },
    );
    const { vertices } = mesh;
    for (let i = 0; i < vertices.length; i += 12) {
      const u = vertices[i + 6],
        v = vertices[i + 7];
      vertices[i + 6] = start + u * length;
      vertices[i + 7] = (side > 0 ? v : 1 - v) ? h : ph;
    }
    return { mesh };
  });
  return merge(parts);
}
const shoulder: Section[] = [
  [7.2, 0.002, 0.68],
  [7.61, 0.025, 0.87],
  [7.67, 0.059, 0.9],
  [7.8, 0.064, 0.36],
  [7.92, 0.04, 0.34],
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
    yield { variant: 1, mesh: roadPanel(d, d + 200) };
    for (const [i, section] of [shoulder, guard].entries()) {
      const mesh = merge([-1, 1].map((side) => ({ mesh: folded(d, d + 200, side, section) })));
      yield { variant: 2 + i, mesh };
    }
  }
}

function roadside(builder: SetBuilder) {
  const { solid } = builder.solids();
  for (let d = roadStart; d < roadEnd; d += 4) {
    for (const side of [-1, 1]) {
      const abscissa = side * 8.114;
      solid(mount(d, abscissa, 0.49, [0.14, 0.56, 0.125]), [0.14, 0.165, 0.19], 0.5, 0.72);
      solid(mount(d, side * 7.874, 0.583, [0.06, 0.042, 0.096]), [0.24, 0.26, 0.27], 0.31, 0.85);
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
    const asphalt = art.surface("asphalt", { variant: 1, normalScale: 0.76 });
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
   let lane=uv.x*${scale};
   let d=uv.y*(-${scale});
   let x=abs(lane);
   let aa=max(uvWidth.x*4.4*.59,.002);
   let blur=max(uvWidth.y*4.4*.58,.001);
   let salt=noise(uv*8.2);
   let sand=clamp(.5+(dot(s.albedo,vec3f(.27,.53,.2))-.017)*8.,.18,1.);
   let grain=saturate(salt*.32+sand*.75);
   let weather=noise(vec2f(lane*1.95,d*.24));
   let paths=abs(fract((lane+.05*sin(.065*d))*.2272727+.5)-.5)*4.4;
   let stain=1.-smoothstep(.11,.55,abs(paths-.81)+weather*.118);
   let seam=min(abs(fract(d*.025+.5)-.5)*40.,abs(x-4.4)*2.);
   let join=1.-smoothstep(.022,.022+blur,seam);
   s.albedo*=vec3f(1.57,1.84,2.15)*(.8+noise(uv*.33)*.37)*(1.-stain*.245)*(1.-join*.51);
   s.albedo+=vec3f(.014,.016,.018)*grain;
   let rim=smoothstep(5.9,7.65,x);
   s.albedo=mix(s.albedo,vec3f(.156,.134,.114)*(.45+.61*grain),rim*.56);
   s.occlusion*=1.-smoothstep(7.16,8.,x)*.48;
   s.roughness=clamp(s.roughness*.96+.03+stain*.027-join*.14,.32,.92);
   let dashed=1.-smoothstep(1.95-blur,1.95+blur,abs(fract(d*.1)-.5)*10.);
   let inner=1.-smoothstep(.078-aa,.078+aa,abs(x-2.20));
   let border=1.-smoothstep(.099-aa,.099+aa,abs(x-6.706));
   let narrow=1.-smoothstep(.033-aa,.033+aa,abs(x-6.921));
   let line=max(max(border,narrow),inner*dashed);
   let start=1.-smoothstep(.15-blur,.15+blur,abs(d-36.));
   let finish=1.-smoothstep(1.05-blur,1.05+blur,abs(d-${courseLength}.));
   let check=select(.023,.93,(i32(floor((lane+8.)*1.9))+i32(floor((d+1.)*1.9)))%2==0);
   let chalk=clamp(grain*.84+weather*.33,.27,.96);
   let paint=vec3f(.99,.94,.82)*chalk;
   let edge=mix(paint,vec3f(1.,.47,.035)*chalk,smoothstep(6.75,6.8,x)*.44);
   s.albedo=mix(s.albedo,edge,max(line,start)*(.81+grain*.18));
   s.roughness=mix(s.roughness,.51,line*.78);
   s.albedo=mix(s.albedo,vec3f(check*chalk),finish);
   return s;
 }
 if(variant==2u){
  let blocks=smoothstep(.01,.024,fract(uv.x*.5));
  let red=step(.5,fract(.25*uv.x));
  let shoulder=mix(vec3f(.96,.915,.8),vec3f(.96,.054,.012),red);
  let dirt=.75+.25*noise(uv*20.);
  s.albedo*=select(shoulder,vec3f(.52,.486,.43),uv.y>.067)*dirt*(.68+blocks*.32);
  return s;
 }
 if(variant==3u){
   let scratch=noise(uv*vec2f(4.,450.));
   let mark=noise(uv*vec2f(.41,7.));
   s.albedo*=vec3f(.57,.63,.72)*(.73+.26*mark+.15*scratch);
   s.roughness=.28+.21*scratch;
   return s;
 }
}
`;
