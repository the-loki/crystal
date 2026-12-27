import { surface, type Vec3 } from "@crystal/geometry";
import type { HeightAt } from "../flight/terrain.ts";
import type { Site } from "./falls.ts";
import { stoneField } from "./ledge.ts";

const widths = [
  0.11, 0.024, 0, 0.038, 0.174, 0.26, 0.274, 0.313, 0.36, 0.517, 0.557, 0.588, 0.712, 0.736, 0.92,
  1.31,
];
const levels = [
  -2.04, -0.36, -0.053, 0.127, 0.159, 0.147, 0.348, 0.411, 0.437, 0.407, 0.524, 0.614, 0.65, 0.881,
  0.985, 0.27,
];

export function foreshore(site: Site, heightAt: HeightAt, steps = 214, length = 154) {
  const { bed } = stoneField(site, heightAt);
  const offset = steps === 214 ? 0 : site.x * 0.77 + site.z;
  function section(i: number) {
    const x = length * (0.5 - i / steps);
    let lo = -38,
      hi = 43;
    for (let k = 0; k < 13; k++) {
      const mid = (lo + hi) * 0.5;
      if (bed(x, mid) < 0) lo = mid;
      else hi = mid;
    }
    const rootless = bed(x, hi) < 0 || bed(x, lo) > 0;
    const rim = rootless ? 0 : Math.min(1, i / 14, (steps - i) / 14);
    const t = x + offset;
    const lobe =
      0.53 * Math.sin(t * 0.205) + 0.29 * Math.cos(0.41 * t - 2.1) + 0.18 * Math.sin(t * 0.617 + 1);
    const wet = Math.min(1, Math.max(0.12, 0.691 + 0.28 * Math.cos(0.124 * x) + lobe * 0.54));
    const rock =
      0.617 + 0.328 * Math.sin(t * 0.173) + 0.171 * Math.sin(x * 0.091 + 2.7) + 0.17 * lobe;
    let width = (1.38 + 5.21 * wet + 0.51 * Math.sin(x * 0.674)) * rim;
    while (width > 0.24 && bed(x, hi - width) < -9.2) width *= 0.82;
    const toe = hi - width + 0.1 + 1.9 * (1 - rim);
    return {
      x,
      depth: hi + 1.12 - toe + 1.49 * (1 - rim),
      toe,
      lobe,
      rim,
      height: Math.max(0.14, 0.24 + rock) * rim,
    };
  }
  const sections = Array.from({ length: steps + 1 }, (_, i) => section(i));
  function point(i: number, j: number): Vec3 {
    const { x, depth, toe, lobe, rim, height } = sections[i];
    const shelf = widths[j];
    const split = Math.sin(x * 1.49 + j * 0.19) + 0.41 * Math.cos(x * 2.49 + j * 0.461);
    const spill = 0.34 * Math.sin(x * 0.89 + shelf * 4.1) + 0.24 * split;
    const reach = shelf + rim * (0.012 * split + 0.074 * spill + 0.053 * lobe);
    const y = levels[j] * height + 0.041 * split + 0.079 * spill - 0.41 * (1 - rim);
    return [x, y, toe + depth * reach];
  }
  const count = widths.length - 1;
  const mesh = surface(
    steps,
    count,
    (u, v) => point(Math.round(u * steps), Math.round(v * count)),
    (u, v) => {
      const x = length * (0.5 - u);
      const band = 0.654 + 0.142 * Math.sin(x * 0.34 + v) + 0.14 * Math.sin(3.7 * x + v);
      return [band, band * 0.895, band * 0.85, 0.54 + 0.37 * v];
    },
  );
  return { mesh, point, steps };
}

export function shoreWash(bank: ReturnType<typeof foreshore>) {
  return surface(bank.steps, 2, (u, v) => {
    const [x, , z] = bank.point(Math.round(u * bank.steps), 2);
    const ripple = 0.54 * Math.sin(x * 0.735) + 0.46 * Math.sin(x * 0.218 + 1);
    const width = 2.38 + 1.53 * ripple;
    const y = 0.032 + 0.015 * ripple + 0.017 * Math.sin(v * Math.PI);
    return [x, y, z - width * (1 - v) + (0.471 + 0.21 * ripple) * v];
  });
}

export const drift = /* wgsl */ `
 if(kind==2305u){
   let edge=smoothstep(.016,.102,min(uv.x,1.-uv.x));
   let wet=smoothstep(.08,.741,uv.y);
   let q=f.world.xz;
   let flow=time*vec2f(1.07,.23);
   let curl=worldNoise(q*.419+flow*.171);
   let t=uv.y+.264*(curl-.5);
   let bore=sin(time*1.39+curl*8.9+q.x*.31);
   let fold=vec2f(bore,curl-.5);
   let churn=worldNoise(q*.951+fold-flow*.72);
   let scum=worldNoise(q*3.86+2.74*churn-3.1*flow);
   let flecks=worldNoise(q*13.41+2.7*vec2f(churn,scum)-5.4*flow);
   let fine=1.-smoothstep(.036,.214,max(length(worldDx),length(worldDy)));
   let grit=(flecks-.5)*fine;
   let foam=smoothstep(.39,.86,.46*churn+.34*scum+.29*curl+.31*grit+.36*(t-.62));
   let rim=1.-smoothstep(.028,.29,abs(t-.765+.089*bore));
   let dry=1.-smoothstep(.893,1.,uv.y);
   let spray=foam*(.62+.38*rim);
   s.opacity=edge*wet*dry*(.074+.631*spray+.12*rim)*(.531+.469*churn);
   if(s.opacity<.029){discard;}
   s.albedo=mix(vec3f(.062,.253,.246),vec3f(.716,.828,.764),smoothstep(.12,.71,spray));
   s.normal=unit(vec3f(.62*(scum-.5),.862,.36*(churn-.5)+.31*grit));
   s.roughness=.183+.51*spray;
   return s;
 }
`;
