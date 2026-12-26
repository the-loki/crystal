import { dial } from "./dial.ts";
export const finish = /* wgsl */ `
  let wash=worldNoise(p*.44);
  let fleck=worldNoise(p*8.13);
  let splash=1.-smoothstep(.48,2.2,f.world.y+.65*wash);
  s.albedo*=.89+.19*wash+.052*fleck-.23*splash;
  s.roughness=.36+.15*wash+.08*fleck-.17*splash;
  s.metallic=.12;
  s.coat=.41;
  s.coatRoughness=.24;
  if (kind==1502u) {
    s.metallic=.72;
    s.roughness=.24+.15*wash;
  }
  if(kind==1503u) {
    s.metallic=.58;
    s.roughness=.092;
    s.coat=.83;
    s.coatRoughness=.071;
  }
  ${dial}
  if (kind==1506u) {
    let edge=min(uv,1.-uv);
    let spread=worldNoise(p*.012);
    let bloom=worldNoise(p*.23);
    let mud=worldNoise(p*.041+spread*1.8);
    let wet=worldNoise(p*.15+mud*2.);
    let bank=min(edge.x,edge.y);
    let border=bank+.024*wash+.095*spread+.064*mud-.07;
    let evaporated=smoothstep(.66,.83,base.r);
    let shelf=1.-smoothstep(.016,.127+.12*evaporated,border);
    let seam=abs(fract((2.*mud+spread+wet*.16)*1.6)-.5);
    let fine=1.-smoothstep(.0002,.004,max(uvWidth.x,uvWidth.y));
    let rim=(1.-smoothstep(.05,.14,seam))*fine;
    let islands=smoothstep(.65,.84,.56*mud+.37*spread+.22*bloom);
    let deposits=shelf+(.21+.64*evaporated)*islands+.23*rim*evaporated;
    let crystals=saturate(deposits*(.82+.21*wet)+.07*bloom);
    let shallow=.48+.54*spread+.19*bloom+.25*mud;
    let salt=mix(vec3f(.71,.62,.52),vec3f(.96,.88,.68),wet);
    s.albedo=mix(base*shallow,salt,crystals);
    s.normal=unit(vec3f(wash-.5,38.,bloom-.5));
    s.metallic=.032;
    s.roughness=.12+.05*wash+.49*crystals+.16*evaporated;
    s.coat=.13;
  }
  if(kind==1510u) {
    let cell=fract(f.world.xz/vec2f(3.6,6.4));
    let gap=min(abs(cell-.5)*vec2f(3.6,6.4),vec2f(1.));
    let seam=1.-smoothstep(.014,.083+max(uvWidth.x,uvWidth.y)*96.,min(gap.x,gap.y));
    s.albedo*=.91+.25*wash-.35*seam;
    s.coat=.07;
    s.roughness=.71+.16*fleck;
    s.metallic=.12;
  }
  if(kind==1507u){
    let powder=worldNoise(p*2.9);
    s.albedo=base*(.77+.21*powder+.18*wash);
    s.roughness=.68+.15*powder;
    s.normal=unit(s.normal+.11*vec3f(powder-.5,wash-.5,fleck-.5));
    s.coat=.15;
    s.metallic=.02;
  }
  if(kind==1508u){
    let grain=smoothstep(.31,.94,worldNoise(vec2f(p.x,f.world.z-time*3.)*.74));
    let ridge=step(.86,fract((f.world.z-time*3.)*.33));
    s.albedo=mix(base,vec3f(.87,.77,.69),grain*.82+ridge*.17);
    s.metallic=.13;
    s.roughness=.63;
  }
`;
