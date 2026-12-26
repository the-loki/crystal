import type { Vec3 } from "@crystal/renderer";
import { tau } from "./parts.ts";
import type { HeightAt } from "./water.ts";

export const patrol = { x: 4140, z: 3230, radius: 156, rate: tau / 84, offset: -1.76 };

// Local full extents, +Z bow. The deck, instrument spar and aft gantry
// move together with the sampling catamaran.
export const samplerHulls = [
  { center: [0, 0.58, 0], size: [3.56, 2.3, 9.64] },
  { center: [0, 2.36, 2], size: [1.61, 1.49, 0.64] },
  { center: [0, 1.56, -4.04], size: [1.52, 1.02, 1.36] },
] as const;

export function boatAt(time: number) {
  const angle = patrol.rate * time + patrol.offset;
  const position: Vec3 = [
    patrol.x + Math.cos(angle) * patrol.radius,
    0.055 * Math.sin(1.83 * time) + 0.044 * Math.sin(2.46 * time),
    patrol.z + Math.sin(angle) * patrol.radius,
  ];
  const rotation: Vec3 = [
    -0.012 + 0.013 * Math.sin(2.46 * time),
    -angle,
    0.026 + 0.022 * Math.cos(1.83 * time),
  ];
  return { position, rotation };
}

export function navigable(heightAt: HeightAt) {
  for (let i = 0; i < 256; i++) {
    const angle = (i * tau) / 256;
    for (const radius of [patrol.radius - 4, patrol.radius, patrol.radius + 4]) {
      if (heightAt(patrol.x + Math.cos(angle) * radius, patrol.z + Math.sin(angle) * radius) > -1.4)
        return false;
    }
  }
  return true;
}

// In the curved track frame, zero cross-current distance follows the hull's past positions.
export const propWash = /* wgsl */ `
  if(kind==1511u) {
    let offset=w-vec2f(${patrol.x}.,${patrol.z}.);
    if(all(abs(offset)<vec2f(222.))){
      let angle=time*${patrol.rate}+${patrol.offset};
      let outboard=vec2f(cos(angle),sin(angle));
      let aft=dot(offset,outboard.yx*vec2f(1.,-1.));
      let radial=dot(offset,outboard);
      if(radial>112. && aft>-5. && aft<91.){
        let across=length(offset)-${patrol.radius}.;
        let reach=max(0.,aft+4.);
        let jets=abs(across)-1.18;
        let bow=jets-.327*reach+.24*ripple;
        let v=vec2f(across,aft-11.67*time);
        let churn=worldNoise(v*vec2f(1.57,.34)+vec2f(crest,foamNoise));
        let ribbon=(1.-smoothstep(.04,.73+.031*reach,abs(bow)));
        let stern=smoothstep(2.7,4.1,aft)*(1.-smoothstep(8.,74.,aft));
        let screws=stern*(1.-smoothstep(.16,.98+reach*.082,abs(jets+.48*ripple)));
        let start=smoothstep(-4.8,-3.2,aft);
        let fan=start*(1.-smoothstep(12.,91.,aft))*ribbon;
        let bubbles=smoothstep(.17,.81,churn+.36*ripple);
        wash+=saturate((fan*.84+screws*1.24)*(.23+.97*bubbles));
        let pulse=cos(5.4*bow-.46*ripple);
        let normal=.118*fan*pulse*clamp(across,-1.,1.);
        slope+=outboard*normal+vec2f(crest-.5,ripple*.55)*(.25*screws+.135*fan);
        shadow=max(shadow,start*(1.-smoothstep(3.4,4.4,aft))*(1.-smoothstep(1.36,2.48,abs(across))));
      }
    }
  }
`;
