import { surface } from "@crystal/geometry";
import { type Kit, mix } from "./kit.ts";

// The two fixed guide tracks at |x| = .164 and .331 stay in the gaps as the nozzle pivots.
function cover(left: number, right: number, start: number, end: number) {
  const columns = left < 0 && right > 0 ? 12 : 8;
  const rows = Math.ceil((end - start) * 22);
  const mesh = surface(columns, rows, (u, v) => {
    const du = Math.min(u, 1 - u) * columns;
    const dv = Math.min(v, 1 - v) * rows;
    const edge = Math.min(1, du, dv);
    const x = mix(left, right, u);
    const trim = 0.021 * Math.max(0, 1 - du);
    const angle = mix(start + trim, end - trim, v) / 0.568;
    const r = 0.554 + edge * (0.026 + 0.011 * Math.sin(u * Math.PI));
    const span = Math.sqrt(r * r - x * x);
    return [x, span * Math.cos(angle), -span * Math.sin(angle)];
  });
  const v = mesh.vertices;
  for (let i = 0; i < v.length; i += 12) {
    v[i + 6] = v[i];
    v[i + 7] = Math.atan2(-v[i + 2], v[i + 1]) * 0.568;
  }
  return mesh;
}

export function bearing(kit: Kit) {
  kit.add("bearing", cover(-0.143, 0.143, -0.792, 0.212), [0.058, 0.077, 0.093]);
  for (const sign of [-1, 1]) {
    const x = sign * 0.248;
    for (const [start, end] of [
      [-0.774, -0.37],
      [-0.361, 0.215],
    ]) {
      kit.add("bearing", cover(x - 0.064, x + 0.064, start, end), [0.212, 0.192, 0.164]);
    }
    const y = sign * 0.41;
    kit.add("bearing", cover(y - 0.058, y + 0.058, -0.721, 0.224), [0.142, 0.159, 0.168]);
  }
}

export const bearingWGSL = /* wgsl */ `
  let q=vec2f(abs(uv.x),uv.y);
  let aa=max(.0005,.56*max(uvWidth.x,uvWidth.y));
  let middle=1.-smoothstep(.142-aa,.142+aa,q.x);
  let track=1.-smoothstep(.066-aa,.066+aa,abs(q.x-.248));
  let seam=min(abs(q.y+.614),abs(q.y-.087));
  let fold=1.-smoothstep(.007-aa,.007+aa,seam);
  let d=abs(q-vec2f(.0,-.237));
  let closure=max(d.x-.093,d.y-.187);
  let pocket=1.-smoothstep(-aa,aa,closure);
  let trench=abs(fract((q.y+.237)*11.0)-.5)*.091;
  let vent=1.-smoothstep(.022-aa,.022+aa,trench);
  let mask=1.-smoothstep(.015,.052,aa);
  let wear=1.-smoothstep(.012-aa,.012+aa,abs(q.x-.204));
  let stud=min(length(vec2f(q.x-.408,abs(q.y+.245)-.274)),length(vec2f(q.x-.084,abs(q.y+.247)-.278)));
  let rim=(1.-smoothstep(.021-aa,.021+aa,stud))*min(1.,.021/aa);
  let bolt=(1.-smoothstep(.01-aa,.01+aa,stud))*min(1.,.01/aa);
  let tab=1.-smoothstep(.047-aa,.047+aa,abs(q.y+.53+q.x*.407));
  let marker=tab*middle;
  let aperture=mix(.45,vent,mask)*pocket;
  s.albedo*=1.-.84*aperture;
  s.albedo=mix(s.albedo,vec3f(.421,.452,.473),max(.61*rim,.53*track*wear*mask));
  s.albedo=mix(s.albedo,vec3f(.929,.304,.036),marker);
  s.albedo*=1.-.76*max(fold*mask,bolt);
  s.metallic=mix(.81,.32,max(marker,middle*.84));
  s.roughness+=.13*middle+.11*aperture;
  s.occlusion*=1.-.53*aperture;
  exposureEdge=max(track*.65,rim);
`;
