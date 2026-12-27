import { surface } from "@crystal/geometry";
import { Frame, tau, type Yard } from "./yard.ts";

// Flow follows the length of the arc. Sample across world X, so a stream has
// no visible seam where the two edges of its cylindrical UV chart meet.
export const aeration = /* wgsl */ `
if(materialVariant()==2119u){
 let lip=f.color.g;
 let shift=f.parameter;
 let across=at.x*.627;
 let slip=uv.y*5.67-2.87*shift;
 let flow=worldNoise(vec2f(across,slip)+f.world.z*.071);
 let spray=worldNoise(vec2f(across*3.41,slip*2.13)+flow*.73);
 let suds=worldNoise(at*1.34+shift*.83+spray);
 let rough=smoothstep(.531,.977,flow*.47+spray*.34+.38*uv.y+.13*lip+.25*suds);
 let depth=smoothstep(.051,.484,uv.y+lip);
 let bubbles=mix(vec3f(.042,.173,.182),vec3f(.758,.883,.821),rough);
 let fray=smoothstep(.27,.71,spray*.59+.41*suds+.247*flow);
 let fade=1.-smoothstep(.54,.91,uv.y-.18*fray)*lip;
 let froth=mix(bubbles,vec3f(.721,.84,.81),lip*fray);
 s.albedo=mix(vec3f(.018,.079,.094),froth,fade)*(.29+.73*depth)*(.79+.37*suds);
 s.normal=unit(f.normal+vec3f(spray-.5,flow-.41,suds-.51)*.49);
 s.normal=select(-s.normal,s.normal,dot(s.normal,frame.eye.xyz-f.world)>=0.);
 s.roughness=.167+.362*rough;
 s.metallic=.031;
 s.occlusion=.634+.354*depth;
 s.emission=s.albedo*(.058+.086*rough);
 return s;
}
`;

export function outflow(yard: Yard, outlets: readonly (readonly [number, number, number])[]) {
  const f = new Frame();
  for (const [x, d, y] of outlets) {
    if (x === -18) continue;
    const head = y - 1.76;
    const reach = x === -68 ? 18.7 : 22.37;
    const centre = 73 + d * (42.37 - reach);
    f.add(
      surface(
        24,
        16,
        (u, v) => {
          const a = u * tau,
            t = v * 1.19;
          const turbulence =
            0.317 * Math.sin(a * 5 + x + t * 1.34) + t * 0.83 * Math.sin(a * 3 + t * 8);
          const r = 4.17 + turbulence + t * 0.96 + t * Math.sin(a * 8 - t * 2.3) * 0.6;
          return [
            x + Math.cos(a) * r,
            head * (1 - t * t) + Math.sin(a) * (r * 0.728 - 0.81 * t),
            73 + d * (42.37 - reach * t),
          ];
        },
        [0.19, 0.03, 0.31, 1],
      ),
    );
    f.add(
      surface(
        42,
        8,
        (u, v) => {
          const a = u * tau;
          const r = v * (13.43 + 1.61 * Math.cos(a * 7 + x) + 1.25 * Math.sin(a * 4));
          return [
            x + r * Math.cos(a),
            1.76 -
              2.06 * v +
              Math.exp(-((v - 0.42) ** 2) * 59) *
                (1.45 + 1.37 * Math.sin(11 * a + x) + 0.85 * Math.cos(17 * a)) +
              v * 0.14 * Math.sin(a * 9 + v * 13),
            centre + r * Math.sin(a) * 1.13,
          ];
        },
        [0.51, 0.91, 0.52, 1],
      ),
    );
  }
  const row = yard.add(f.finish(), undefined, 2119);
  row.castShadow = false;
  yard.animate((time) => {
    const item = row.instances[0];
    if (item.parameter === time) return;
    item.parameter = time;
    row.revision++;
  });
}
