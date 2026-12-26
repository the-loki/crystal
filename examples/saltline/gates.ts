import { surface, transform } from "@crystal/geometry";
import type { Renderer } from "@crystal/renderer";
import { mount, SetBuilder } from "./build.ts";
import { gateHalfWidth, gates } from "./field.ts";
import { smooth } from "./islands.ts";
import { trackPosition } from "./road.ts";

export function gateVisible(i: number, distance: number, lastGate: number) {
  const dz = gates[i][0] - distance;
  return i > lastGate && dz >= 0 && dz <= 223;
}

export function gateArrows(index: number) {
  const [d, lane] = gates[index];
  return surface(32, 2, (u, v) =>
    trackPosition(d - 11.85 + 12.8 * u, lane + (2 * v - 1) * gateHalfWidth, 0.027),
  );
}
export function gateFace() {
  return surface(4, 4, (u, v) => [(0.5 - u) * gateHalfWidth * 2.2, v * 4.73, 0]);
}

export function createGates(renderer: Renderer) {
  const kit = new SetBuilder(renderer);
  try {
    const pad = kit.material({ variant: 9 }),
      arch = kit.material({ variant: 10 });
    const face = kit.upload(gateFace());
    const rows = gates.map(([d, lane], i) => {
      const entry = kit.group(gateArrows(i), {
        transparent: true,
        surface: "custom",
        pbr: pad,
        castShadow: false,
      });
      const panel = kit.group(face, {
        transparent: true,
        surface: "custom",
        pbr: arch,
        castShadow: false,
      });
      const floor = { model: transform(), emissive: 1 },
        icon = { model: mount(d, lane, 0.022), emissive: 1 };
      const end = kit.batches.length;
      kit.batches[end - 2].revision = -1;
      kit.batches[end - 1].revision = -1;
      let previous = -1;
      return (distance: number, lastGate: number) => {
        const t = gateVisible(i, distance, lastGate) ? smooth(223, 172, d - distance) : 0;
        if (t === previous) return;
        previous = t;
        entry.length = panel.length = 0;
        if (t) {
          icon.emissive = floor.emissive = t;
          entry.push(floor);
          panel.push(icon);
        }
        for (const slot of [end - 2, end - 1]) {
          const item = kit.batches[slot];
          item.revision = (item.revision ?? 0) + 1;
        }
      };
    });
    function update(distance: number, lastGate: number) {
      for (const row of rows) row(distance, lastGate);
    }
    return Object.assign(kit, { update });
  } catch (error) {
    kit.destroy();
    throw error;
  }
}

export const gateSurfaceWGSL = /* wgsl */ `
if(materialVariant()==9u||materialVariant()==10u){
  let lime=vec3f(.548,1.,.008);
  let warm=vec3f(.94,1.,.313);
  let fade=s.emission.x;
  var alpha=0.;
  var lum=vec3f(0.);
  if(materialVariant()==9u){
    let q=vec2f(uv.x,abs(uv.y*2.-1.));
    let a=max(.008,uvWidth.x*1.64);
    let stripe=abs(fract(q.x*4.+q.y*.41)-.53);
    let mark=(1.-smoothstep(.123-a,.123+a,stripe))*(1.-smoothstep(.646,.723,q.y));
    let scan=.46+.54*smoothstep(-.35,.96,cos(q.x*11.8-time*8.4));
    let rail=smoothstep(.88,.939,q.y)*(1.-smoothstep(.962,.997,q.y));
    let end=smoothstep(.012,.173,q.x)*(1.-smoothstep(.958,1.,q.x));
    alpha=(.102+.697*mark+.88*rail)*end;
    lum=lime*(.46+scan*.98)+warm*rail;
  }else{
    let q=vec2f((uv.x-.5)*4.51,uv.y*4.73);
    let dx=abs(abs(q.x)-2.05);
    let aa=max(.008,uvWidth.x*2.4);
    let line=(1.-smoothstep(.026-aa,.026+aa,dx))*(1.-smoothstep(.42,2.17,q.y));
    let shine=(1.-smoothstep(0.,.41,dx))*(1.-smoothstep(0.,2.87,q.y));
    let edge=line+shine*.61;
    let center=q-vec2f(0.,3.09+.137*sin(time*3.72));
    let r=length(center);
    let arc=abs(r-.71);
    let ring=(1.-smoothstep(.036-aa,.036+aa,arc));
    let dial=1.-smoothstep(.67,.73,r);
    let p1=center*1.21;
    let blade=p1.x-p1.y*.67;
    let p2=select(p1,-p1,p1.y<0.);
    let outer=max(p2.y-.56,max(blade-.16,-blade-.155));
    let inner=max(abs(p1.y)-.075,abs(p1.x)-.337);
    let tip=max(abs(p2.x+.055-p2.y*.54)-(.306-.48*p2.y),p2.y-.60);
    let spark=1.-smoothstep(-aa,aa,min(inner,min(outer,tip)));
    let glow=.42*exp(-6.*arc);
    let dots=q*vec2f(6.,3.)-vec2f(0.,time*3.);
    let embers=step(.896,hash(floor(dots)))*(1.-smoothstep(.045,.137,length(fract(dots)-.5)))*(1.-smoothstep(.9,2.5,q.y));
    let shape=ring+spark+edge+embers*.89;
    alpha=max(.66*dial,shape+glow);
    lum=mix(vec3f(.006,.023,.011),lime,saturate(shape+glow))*(1.+shape*.77)+vec3f(.028,.034,0.)*spark;
  }
  s.albedo=vec3f(0.);
  s.emission=lum;
  s.opacity=alpha*fade;
  s.roughness=1.;
  return s;
}
`;
