import { surface } from "@crystal/geometry";
import { type Jet, point } from "./falls.ts";

export function plungePool(jet: Jet) {
  const [x, , z] = point(jet, 0.5, 1);
  const radius = 9 + jet.width * 1.37;
  const power = Math.sqrt(jet.height / 328);
  return surface(
    30,
    30,
    (u, v) => {
      const a = 2 * u - 1,
        b = 1 - 2 * v;
      const d = Math.hypot(a, b);
      const edge = Math.exp(-46 * (d - 0.174) ** 2);
      const foam =
        0.79 + 0.15 * Math.cos(24 * a + x) * Math.sin(33 * b) + 0.11 * Math.cos(21 * b + a);
      return [x + a * radius, 0.021 + edge * foam * power * 1.28, z + b * radius * 0.68];
    },
    [radius / 32, power, 0.5 + 0.448 * Math.sin(x)],
  );
}

export const poolLight = /* wgsl */ `
 if(kind==2302u){
    let q=(uv-.5)*2.;
    let r=length(q);
    if(r>=1.){discard;}
    let reach=base.r*32.;
    let dist=r*reach;
    let radial=q/max(.001,r);
    let age=dist-time*3.84;
    let pixel=max(uvWidth.x,uvWidth.y)*reach*2.;
    let fine=1.-smoothstep(.018,.105,pixel);
    let wide=1.-smoothstep(.09,.436,pixel);
    let p=q*reach+base.b*31.;
    let surge=worldNoise(p*.39+vec2f(-.57,.22)*time);
    let swirl=worldNoise(vec2f(age*.43,2.*radial.y+radial.x*3.21)+surge*1.4);
    let wave=cos(3.11*age+surge*3.31+swirl*2.);
    let fold=p+vec2f(wave,swirl-.5)*.51;
    let breakage=worldNoise(fold*1.74+vec2f(-1.8,1.3)*time);
    let foam=worldNoise(fold*4.41+vec2f(-1.81,1.3)*time+breakage);
    let drops=worldNoise(p*14.+2.1*vec2f(breakage,swirl));
    let rings=.09*wave*wide+.15*(foam-.5)*wide+.25*(drops-.5)*fine;
    let fringe=1.-smoothstep(.54,.978,r);
    let white=smoothstep(.23,.62,.4*surge+.39*breakage+.24*swirl+rings+.31-r*.91);
    let tint=mix(vec3f(.048,.268,.278),vec3f(.791,.879,.852),white);
    s.opacity=fringe*saturate(.89*white+.22+.37*swirl+.17*wave);
    if(s.opacity<.006){discard;}
    s.albedo=tint*(.72+.3*breakage+.31*rings);
    s.roughness=mix(.201,.631,white);
    s.normal=unit(s.normal+.42*vec3f(foam-.5,rings,breakage-.5)+.29*vec3f(wave,0.,surge-.5)*wide);
    s.emission=tint*vec3f(.021,.029,.043)*saturate(frame.radiance.g*.32);
    return s;
 }
`;
