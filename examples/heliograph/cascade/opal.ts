import { type MeshPart, merge, surface } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import { stoneField } from "./ledge.ts";
import type { Channel } from "./placement.ts";

const profile = [
  0, 0.42, 0.68, 0.748, 0.782, 0.826, 0.84, 0.877, 0.923, 0.963, 0.98, 1.11, 1.18, 1.36,
];
const levels = [
  0, 0, 0, 0.008, 0.064, 0.151, 0.146, 0.019, -0.211, -0.193, -0.254, -0.249, -0.404, -0.54,
];

export function rimstone(site: Channel, heightAt: HeightAt) {
  const { random, bed } = stoneField(site, heightAt);
  const fans: MeshPart[] = [];
  function pool(
    x: number,
    z: number,
    a: number,
    b: number,
    water: boolean,
    base = bed(x, z) + 0.27 + 0.862 * random(),
  ) {
    const phase = random() * 12.47,
      lean = (random() - 0.5) * 0.564;
    const tone = random(),
      age = random();
    const mesh = surface(
      32,
      profile.length - 1,
      (u, v) => {
        const angle = (u === 1 ? 0 : u) * 2 * Math.PI;
        const i = Math.round((profile.length - 1) * v);
        const r = profile[i];
        const scallop = Math.sin(3 * angle + phase) * 0.169 + 0.11 * Math.cos(5 * angle - phase);
        const rim =
          0.053 * Math.sin(8 * angle + phase) + 0.046 * Math.sin(11 * angle + phase * 4.1);
        const span = r * (0.989 + scallop + rim);
        const across = span * Math.cos(angle) * a;
        const depth = span * Math.sin(angle) * b + across * lean;
        const X = x + across,
          Z = z + depth;
        const floor = bed(X, Z);
        const blend = Math.max(0, (i - 8) / 5);
        const ripples = i < 3 ? 0 : 0.113 * scallop + 0.46 * rim;
        const shelf = base + levels[i] * (0.71 + age) + ripples;
        const y = shelf + (floor - 0.44 - shelf) * blend;
        return [X, y, Z];
      },
      () => [water ? 1 : 0, tone, age, 0.94],
    );
    fans.push({ mesh });
  }
  for (let i = 2; i < site.path.length; i++) {
    const [z, x, y, r] = site.path[i];
    for (const side of [-1, 1]) {
      const offset = r + 4.1 + 9.6 * random();
      const radius = 5.3 + 6.64 * random();
      pool(
        x + side * offset,
        z + random() * 4.63,
        radius,
        2.67 + 3.32 * random(),
        random() > 0.27,
        y - 0.41 * random(),
      );
      if (random() > 0.41) continue;
      const across = x + side * (offset + radius + 0.718);
      pool(
        across,
        z + (random() - 0.5) * 8.21,
        4.6 + 7.6 * random(),
        2.54 + 2.17 * random(),
        random() > 0.34,
      );
    }
  }
  const [z, x, y] = site.path[site.path.length - 1];
  pool(x, z + 2.3, 12.1, 8.2, true, y + 0.139);
  return merge(fans);
}

export const opal = /* wgsl */ `
 if(kind==2307u){
   let footprint=max(length(worldDx),length(worldDy));
   let detail=1.-smoothstep(.017,.147,footprint);
   let bands=worldNoise(p*.55+base.b*41.);
   let flake=worldNoise(p*3.84+bands*1.73);
   let pores=worldNoise(p*18.39+1.71*flake);
   let tide=uv.y+.06*(bands-.5)+.057*(flake-.5);
   let wet=(1.-smoothstep(.184,.264,tide))*base.r;
   let falls=worldNoise(f.world.xz*vec2f(.91,1.13)+time*vec2f(.171,.42));
   let surge=worldNoise(f.world.xz*4.15+falls*1.17-time*vec2f(.48,.97));
   let shallow=smoothstep(.041,.341,tide+.17*(bands-.5));
   let deep=mix(vec3f(.017,.216,.183),vec3f(.037,.438,.491),base.g);
   let water=mix(deep,vec3f(.363,.639,.517),shallow);
   let ocher=vec3f(.535,.261,.083);
   let chalk=vec3f(.894,.802,.657);
   let terrace=smoothstep(.33,.847,.48*flake+.317*bands+.27*base.g-.131*base.r);
   let amber=mix(chalk,ocher,terrace*.77);
   let ripple=sin(f.world.y*36.+5.1*bands+3.63*flake);
   let micro=detail*((pores-.5)+.31*ripple);
   let salt=amber*(.94+.072*micro+.21*(flake-.5));
   s.albedo=mix(salt,water*(.77+.31*falls+.16*surge),wet);
   let spec=mix(vec2f(flake-.5,micro)*.31,vec2f(falls-.5,surge-.5)*.146,wet);
   s.normal=unit(s.normal+vec3f(spec.x,0.,spec.y));
   s.roughness=mix(.724+.112*micro,.153+.073*surge,wet);
   return s;
 }
`;
