import { sphere, type Vec3 } from "@crystal/geometry";
import { ramp } from "../solar/frame.ts";
import type { strider } from "./stride.ts";
import { ergSite, mount, type Yard } from "./yard.ts";

export const dustWGSL = /*wgsl*/ `
 if(kind==1956u){
   let facing=unit(frame.eye.xyz-f.world);
   let angle=abs(dot(s.normal,facing));
   let wind=vec2f(.74,-.91)*time;
   let haze=vec2f(q.x+.337*q.y,f.world.y+.417*q.y)-wind;
   let broad=noise(haze*.236);
   let curl=noise(haze*.696+vec2f(broad,-broad)*1.7);
   let fine=noise(haze*1.79-curl*.873);
   let mist=smoothstep(.235,.681,.43*broad+.39*curl+.18*fine);
   let edge=smoothstep(.039,.824,angle);
   let vertical=1.-smoothstep(.718,.995,uv.y);
   s.opacity=saturate(f.parameter)*edge*vertical*(.117+.561*mist);
   s.albedo=vec3f(.57,.332,.182)*(.423+.412*curl);
   s.emission=s.albedo*(.034+.087*frame.radiance.r);
   s.metallic=0.;
   s.roughness=1.;
   s.normal=vec3f(0.,1.,0.);
   return s;
 }
`;

export function puff() {
  return { ...mount(), parameter: 0 };
}
export function settle(
  item: ReturnType<typeof puff>,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  density: number,
) {
  const m = item.model;
  m[0] = rx;
  m[5] = ry;
  m[10] = rz;
  m[12] = ergSite[0] + x;
  m[13] = ergSite[1] + y;
  m[14] = ergSite[2] + z;
  item.parameter = density;
}

export function trail(site: Yard, ship: ReturnType<typeof strider>) {
  const dust = ship.legs.flatMap(() => [puff(), puff()]);
  const m = ship.body.model;
  site.add(sphere(1, 14, 8), dust, {
    variant: 1956,
    motion: "footfall",
    anchor: m,
    range: 1840,
    transparent: true,
  });
  return (eye: Vec3) => {
    const d = Math.hypot(eye[0] - m[12], eye[1] - m[13], eye[2] - m[14]);
    if (d >= 1840) return;
    const opacity = 1 - ramp(d, 1260, 1840);
    for (const [i, leg] of ship.legs.entries()) {
      const { x, z, age } = leg.trace;
      const t = age / 3;
      const dx = age * (4.562 + 0.96 * Math.sin(i)),
        dz = age * (2.97 + Math.cos(i));
      const h = site.ground(x, z);
      const fade = opacity * ramp(t, 0, 0.028) * (1 - ramp(t, 0.131, 0.987));
      const w = 12.6 + 23 * t;
      settle(
        dust[2 * i],
        x + dx,
        h + 0.936 + age * 1.511,
        z + dz,
        w,
        4.39 + age * 2.647,
        w * 1.07,
        0.913 * fade,
      );
      settle(
        dust[2 * i + 1],
        x + dx * 1.12 - 2.4,
        h + 1.35 + age * 3.581,
        z + dz * 1.28 + 2.7,
        w * 0.614,
        4 + age * 2.896,
        w * 0.72,
        0.628 * fade,
      );
    }
  };
}
