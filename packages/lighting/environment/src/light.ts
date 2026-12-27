import { cube, type Maps } from "./bake.ts";

export function layout(): GPUBindGroupLayoutEntry[] {
  const visibility = GPUShaderStage.FRAGMENT;
  return [
    { binding: 16, visibility, texture: { viewDimension: "cube" } },
    { binding: 17, visibility, texture: { viewDimension: "cube" } },
    { binding: 18, visibility, texture: { viewDimension: "2d" } },
    { binding: 19, visibility, buffer: { type: "uniform" } },
  ];
}

export function bindings(maps: Maps, controls: GPUBuffer): GPUBindGroupEntry[] {
  return [
    { binding: 16, resource: cube(maps.specular) },
    { binding: 17, resource: cube(maps.diffuse) },
    { binding: 18, resource: maps.brdf.createView() },
    { binding: 19, resource: { buffer: controls } },
  ];
}

export function illumination(overlay = "") {
  return /* wgsl */ `
${overlay}
struct Probe {
  rotation: vec2f,
  intensity:f32,
  local:f32,
  center:vec4f,
  radius:vec4f,
  eye:vec4f,
}

@group(2) @binding(16) var probeRadiance:texture_cube<f32>;
@group(2) @binding(17) var probeDiffuse:texture_cube<f32>;
@group(2) @binding(18) var probeDfg:texture_2d<f32>;
@group(2) @binding(19) var<uniform> probe:Probe;

fn environmentDirection(d:vec3f)->vec3f{
  let cs=probe.rotation;
  return vec3f(cs.x*d.x-cs.y*d.z,d.y,cs.y*d.x+cs.x*d.z);
}
fn probeRay(p:vec3f,d:vec3f)->vec3f {
  let q=p-probe.center.xyz;
  let extent=probe.radius.xyz;
  if(probe.local<.5||any(abs(q)>extent)){return d;}
  let inv=1./max(abs(d),vec3f(1e-8));
  let distanceToWall=(extent-q*sign(d))*inv;
  let t=min(distanceToWall.x,min(distanceToWall.y,distanceToWall.z));
  return p-probe.eye.xyz+d*t;
}
fn bounce(f:Fragment,s:Surface,v:vec3f,f0:vec3f,nv:f32,baked:vec3f)->vec3f {
  let n=environmentDirection(s.normal);
  let r=environmentDirection(probeRay(f.world,reflect(-v,s.normal)));
  let mip=s.roughness*f32(textureNumLevels(probeRadiance)-1u);
  let lambert=textureSampleLevel(probeDiffuse,mapSampler,n,0.).rgb*probe.intensity;
  let distant=textureSampleLevel(probeRadiance,mapSampler,r,mip).rgb*probe.intensity;
  let spec=${overlay ? "localSpecular(distant,f.world,reflect(-v,s.normal),s.roughness)" : "distant"};
  let ab=textureSampleLevel(probeDfg,mapSampler,vec2f(nv,s.roughness),0.).rg;
  let single=f0*ab.x+ab.y;
  let missing=saturate(1.-ab.x-ab.y);
  let avg=f0+(1.-f0)/21.;
  let extra=single*avg*missing/max(vec3f(1e-5),1.-avg*missing);
  let kd=saturate(1.-single-extra)*(1.-s.metallic);
  let diffuse=(lambert+baked*INV_PI)*s.albedo*kd;
  return (diffuse+spec*single+lambert*extra)*s.occlusion;
}
`;
}
export const lighting = illumination();
