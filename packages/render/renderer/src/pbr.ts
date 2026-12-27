export type Variant = "plain" | "maps" | "attributes";

export function mappedVertex(attributes: boolean) {
  return attributes
    ? /* wgsl */ `
  let m=mat3x3f(instance.model[0].xyz,instance.model[1].xyz,instance.model[2].xyz);
  let tangent=vec4f(unit(m*v.tangent.xyz),v.tangent.w*sign(determinant(m)));`
    : "";
}

export function mappedSurface(attributes: boolean, pull = false) {
  return /* wgsl */ `
struct MapFactors {
  emissionCutoff:vec4f,
  controls:vec4f,
  coat:vec4f,
}
@group(2) @binding(8) var tangentMap:texture_2d<f32>;
@group(2) @binding(9) var packedMap:texture_2d<f32>;
@group(2) @binding(10) var bakedOcclusion:texture_2d<f32>;
@group(2) @binding(11) var radianceMap:texture_2d<f32>;
@group(2) @binding(12) var coverageMap:texture_2d<f32>;
@group(2) @binding(13) var<uniform> maps:MapFactors;
@group(2) @binding(14) var materialSampler:sampler;

fn coverageAlpha(uv:vec2f,alpha:f32) -> f32 {
  var value=alpha*maps.controls.z;
  if((u32(maps.controls.w)&8u)!=0u){value*=textureSample(coverageMap,materialSampler,uv).r;}
  return value;
}

struct MaskVertex {
  @builtin(position) position:vec4f,
  @location(0) uv:vec2f,
  @location(1) opacity:f32,
}
@vertex fn maskedCaster(${pull ? "@builtin(vertex_index) j:u32" : "v:Vertex"},@builtin(instance_index) i:u32)->MaskVertex {
  ${pull ? "let v=pullVertex(i*2u+1u,j);" : ""}
  return MaskVertex(casterPosition(v,i),v.uv,${attributes ? "v.opacity" : "1.0"});
}
@fragment fn coverage(f:MaskVertex){
  if(coverageAlpha(f.uv,textureSample(albedoMap,materialSampler,f.uv).a*f.opacity)<maps.emissionCutoff.w){discard;}
}

fn tangentNormal(f:Fragment,n:vec3f,local:vec3f) -> vec3f {
  let dx=dpdx(f.world);
  let dy=dpdy(f.world);
  let du=dpdx(f.uv);
  let dv=dpdy(f.uv);
  let det=du.x*dv.y-du.y*dv.x;
  let inverse=sign(det)/max(abs(det),1e-20);
  var tangent=(dx*dv.y-dy*du.y)*inverse;
  let bitangent=(dy*du.x-dx*dv.x)*inverse;
  var handed=sign(dot(cross(n,tangent),bitangent));
  ${
    attributes
      ? `if(abs(f.tangent.w)>0.5){
    tangent=f.tangent.xyz;
    handed=sign(f.tangent.w);
  }`
      : ""
  }
  let t=unit(tangent-n*dot(n,tangent));
  let b=cross(n,t)*handed;
  let mapped=t*local.x+b*local.y+n*local.z;
  if(handed==0.0 || dot(t,t)<0.5 || dot(mapped,mapped)<1e-12){return n;}
  return unit(mapped);
}

fn applyMaps(f:Fragment,input:Surface)->Surface {
  var s=input;
  let flags=u32(maps.controls.w);
  var orm=vec3f(1.0);
  if((flags&1u)!=0u){orm=textureSample(packedMap,materialSampler,f.uv).rgb;}
  if((flags&2u)!=0u){orm.r=textureSample(bakedOcclusion,materialSampler,f.uv).r;}
  s.occlusion*=mix(1.0,orm.r,maps.controls.y);
  s.roughness*=orm.g;
  s.metallic*=orm.b;
  var emitted=maps.emissionCutoff.rgb;
  if((flags&4u)!=0u){emitted*=textureSample(radianceMap,materialSampler,f.uv).rgb;}
  s.emission+=emitted;
  if(maps.controls.x!=0.0){
    let local=2.0*textureSample(tangentMap,materialSampler,f.uv).rgb-1.0;
    let gain=vec3f(maps.controls.xx,1.0)/max(1.0,abs(maps.controls.x));
    s.normal=tangentNormal(f,s.normal,local*gain);
  }
  return s;
}
`;
}
