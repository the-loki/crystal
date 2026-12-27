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
        transparent: "foreground",
        surface: "custom",
        pbr: pad,
        castShadow: false,
      });
      const panel = kit.group(face, {
        transparent: "foreground",
        surface: "custom",
        pbr: arch,
        castShadow: false,
      });
      const floor = { model: transform(), parameter: 1 },
        icon = { model: mount(d, lane, 0.022), parameter: 1 };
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
          icon.parameter = floor.parameter = t;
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
  let lime=vec3f(.55,1.,.009);
  let flash=vec3f(1.2,1.39,.74);
  let ink=vec3f(.004,.012,.024);
  let fade=f.parameter;
  var alpha=0.;
  var lum=vec3f(0.);
  if(materialVariant()==9u){
    let q=vec2f(uv.x,abs(uv.y*2.-1.));
    let aa=max(.002,uvWidth.x+.26*uvWidth.y);
    let lateral=max(.004,uvWidth.y*1.7);
    let phase=q.x+.104*q.y;
    let turn=fract(phase*4.-.18);
    let band=abs(turn-.5)*.25;
    let arrow=max(band-.028,(q.y-.64)*.13);
    let edge=1.-smoothstep(.016-aa,.016+aa,arrow);
    let solid=1.-smoothstep(-aa,aa,arrow);
    let spine=1.-smoothstep(.002-aa,.004+aa,abs(band-.052));
    let tick=1.-smoothstep(.648,.699,q.y);
    let rail=abs(q.y-.88);
    let track=1.-smoothstep(.048-lateral,.048+lateral,rail);
    let outer=1.-smoothstep(.111-lateral,.111+lateral,rail);
    let pulse=.5+.5*cos(q.x*10.8-time*8.7);
    let wave=pulse*pulse*pulse;
    let spark=1.-smoothstep(.09,.19,abs(fract(q.x*13.-time*3.3)-.5));
    let core=1.-smoothstep(.013-lateral,.013+lateral,rail);
    let slats=spark*(1.-smoothstep(.018-lateral,.018+lateral,abs(q.y-.739)));
    let fill=max(solid,track)+slats*.82+spine*tick*wave;
    let end=smoothstep(.005,.086,q.x)*(1.-smoothstep(.946,1.,q.x));
    alpha=(.13+.87*max(max(edge,outer),fill))*end;
    let charge=lime*(1.13+.61*wave);
    let lamp=mix(charge,flash*1.2,saturate(core*(wave+.31)+slats+solid*wave*.54));
    lum=mix(ink,lamp,saturate(fill)) + lime*.08*wave*(1.-edge);
  }else{
    let q=vec2f((uv.x-.5)*4.51,uv.y*4.73);
    let aa=max(.006,max(uvWidth.x*2.9,uvWidth.y*3.05));
    let dx=abs(abs(q.x)-1.994);
    let line=1.-smoothstep(.038-aa,.038+aa,dx);
    let trim=1.-smoothstep(.094-aa,.094+aa,dx);
    let end=1.-smoothstep(1.32,1.76,q.y);
    let stripe=smoothstep(.18,.28,fract(q.y*2.49-time*1.8-abs(q.x)*.89));
    let beam=(.7+.3*stripe)*line*end;
    let flare=exp(-8.*dx)*(1.-smoothstep(.22,2.43,q.y));
    let center=q-vec2f(0.,3.078+.084*sin(time*3.72));
    let r=length(center);
    let arc=abs(r-.727);
    let ring=1.-smoothstep(.041-aa,.041+aa,arc);
    let dial=1.-smoothstep(.862-aa,.862+aa,r);
    let track=1.-smoothstep(.015-aa,.015+aa,abs(r-.611));
    let sweep=abs(dot(center,vec2f(sin(time*2.7),cos(time*2.7))));
    let marker=smoothstep(.31,.32,sweep);
    let p1=center*1.14;
    let tip=select(p1,-p1,p1.y<0.);
    let blade=max(abs(tip.x-.737*tip.y+.094)-(.205-.368*tip.y),tip.y-.56);
    let middle=max(abs(p1.x-p1.y*.83)-.296,abs(p1.y)-.068);
    let bolt=1.-smoothstep(-aa,aa,min(middle,blade));
    let city=abs(abs(q.x)-1.683);
    let slash=1.-smoothstep(.023-aa,.023+aa,abs(city-.098));
    let flag=slash*(1.-smoothstep(.5,1.,q.y))*stripe;
    let halo=exp(-10.*arc);
    let fill=ring+bolt+track*marker*.64+beam+flare*.27+flag*.68;
    alpha=max(dial,max(end*trim,flag)+.58*flare+.33*halo);
    let light=mix(lime,flash*.8,saturate(ring*(1.-marker)+beam+flag));
    lum=mix(ink,light*(1.31+.32*bolt),saturate(fill)) + lime*.087*halo;
  }
  s.albedo=vec3f(0.);
  s.emission=lum;
  s.opacity=saturate(alpha)*fade;
  s.roughness=1.;
  return s;
}
`;
